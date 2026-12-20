const { execFile } = require("child_process");
const { promisify } = require("util");
const fsp = require("fs/promises");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { SKILL_TAXONOMY, canonicalizeSkill } = require("../data/targetRoles");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

const execFileAsync = promisify(execFile);

const MAX_UNCOMPRESSED_BYTES = 10 * 1024 * 1024; // 10 MB zip/deflate safety cap
const ML_SERVICE_TIMEOUT_MS = 12000;
const OCR_MIN_WORDS_THRESHOLD = 15; // Below this, PDF is considered insufficient text / likely scanned
const OCR_MAX_PAGES = 10;
const OCR_TIMEOUT_MS = 30000;
const OCR_MAX_BUFFER_BYTES = 5 * 1024 * 1024;

/* -------------------------------------------------------------------------- */
/* XML & Text Helpers                                                         */
/* -------------------------------------------------------------------------- */

function decodeXmlEntities(str) {
    return String(str)
        .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
        .replace(/&quot;/g, "\"")
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
}

function normalizeExtractedText(raw) {
    return String(raw || "")
        .replace(/\0/g, " ")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/[ \t\f\v]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

/* -------------------------------------------------------------------------- */
/* Pure Node.js DOCX Extractor (ZIP local headers + OOXML parser)             */
/* -------------------------------------------------------------------------- */

function readZipEntries(buffer) {
    const entries = new Map();
    let offset = 0;
    const minHeaderLen = 30;
    let totalUncompressed = 0;

    while (offset + minHeaderLen <= buffer.length) {
        const sig = buffer.readUInt32LE(offset);
        if (sig !== 0x04034b50) break;

        const compressionMethod = buffer.readUInt16LE(offset + 8);
        const compressedSize = buffer.readUInt32LE(offset + 18);
        const uncompressedSize = buffer.readUInt32LE(offset + 22);
        const filenameLength = buffer.readUInt16LE(offset + 26);
        const extraLength = buffer.readUInt16LE(offset + 28);

        const nameStart = offset + minHeaderLen;
        const dataStart = nameStart + filenameLength + extraLength;
        const dataEnd = dataStart + compressedSize;

        if (dataEnd > buffer.length || nameStart + filenameLength > buffer.length) break;

        const filename = buffer.subarray(nameStart, nameStart + filenameLength).toString("utf8");
        const isDocxXml =
            filename === "word/document.xml" ||
            /^word\/header\d*\.xml$/i.test(filename) ||
            /^word\/footer\d*\.xml$/i.test(filename);

        if (isDocxXml && compressedSize > 0) {
            if (uncompressedSize > MAX_UNCOMPRESSED_BYTES) {
                throw AppError.badRequest(
                    "DOCX document exceeds safe uncompressed size limit",
                    undefined,
                    "RESUME_PARSE_LIMIT"
                );
            }
            const rawSlice = buffer.subarray(dataStart, dataEnd);
            const content =
                compressionMethod === 0
                    ? rawSlice
                    : compressionMethod === 8
                        ? zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
                        : null;

            if (content) {
                totalUncompressed += content.length;
                if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
                    throw AppError.badRequest(
                        "DOCX document exceeds safe uncompressed size limit",
                        undefined,
                        "RESUME_PARSE_LIMIT"
                    );
                }
                entries.set(filename, content.toString("utf8"));
            }
        }

        offset = dataEnd;
    }

    // Fallback: parse Central Directory if data descriptors set compressedSize = 0
    if (!entries.has("word/document.xml")) {
        const eocdSig = 0x06054b50;
        let eocdOffset = -1;
        const searchStart = Math.max(0, buffer.length - 65558);
        for (let i = buffer.length - 22; i >= searchStart; i--) {
            if (buffer.readUInt32LE(i) === eocdSig) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset !== -1) {
            const cdSize = buffer.readUInt32LE(eocdOffset + 12);
            const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
            let pos = cdOffset;
            const cdEnd = Math.min(buffer.length, cdOffset + cdSize);

            while (pos + 46 <= cdEnd && buffer.readUInt32LE(pos) === 0x02014b50) {
                const method = buffer.readUInt16LE(pos + 10);
                const compSize = buffer.readUInt32LE(pos + 20);
                const fnameLen = buffer.readUInt16LE(pos + 28);
                const extraLen = buffer.readUInt16LE(pos + 30);
                const commentLen = buffer.readUInt16LE(pos + 32);
                const localHeaderOffset = buffer.readUInt32LE(pos + 42);
                const fname = buffer.subarray(pos + 46, pos + 46 + fnameLen).toString("utf8");

                const isDocxXml =
                    fname === "word/document.xml" ||
                    /^word\/header\d*\.xml$/i.test(fname) ||
                    /^word\/footer\d*\.xml$/i.test(fname);

                if (isDocxXml && localHeaderOffset + 30 <= buffer.length) {
                    const lNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
                    const lExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
                    const lDataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
                    const lDataEnd = lDataStart + compSize;
                    if (lDataEnd <= buffer.length && compSize > 0) {
                        const rawSlice = buffer.subarray(lDataStart, lDataEnd);
                        const content =
                            method === 0
                                ? rawSlice
                                : method === 8
                                    ? zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
                                    : null;
                        if (content) {
                            entries.set(fname, content.toString("utf8"));
                        }
                    }
                }
                pos += 46 + fnameLen + extraLen + commentLen;
            }
        }
    }

    return entries;
}

function xmlToPlainText(xml) {
    const withBreaks = String(xml)
        .replace(/<w:tab\s*\/>/gi, " ")
        .replace(/<w:br\s*[^>]*\/>/gi, "\n")
        .replace(/<\/w:p>/gi, "\n")
        .replace(/<\/w:tr>/gi, "\n")
        .replace(/<\/w:tc>/gi, " | ")
        .replace(/<[^>]+>/g, "");
    return decodeXmlEntities(withBreaks);
}

function extractTextFromDocxBuffer(buffer) {
    const warnings = [];
    let entries;
    try {
        entries = readZipEntries(buffer);
    } catch (err) {
        if (err instanceof AppError) throw err;
        throw AppError.badRequest("Could not decompress DOCX resume archive", undefined, "RESUME_PARSE_ERROR");
    }

    if (!entries.has("word/document.xml")) {
        throw AppError.badRequest(
            "DOCX file is missing readable word/document.xml content",
            undefined,
            "RESUME_PARSE_ERROR"
        );
    }

    const parts = [];
    for (const [name, xml] of entries.entries()) {
        if (name === "word/document.xml") continue;
        parts.push(xmlToPlainText(xml));
    }
    parts.unshift(xmlToPlainText(entries.get("word/document.xml")));

    const text = normalizeExtractedText(parts.join("\n"));
    if (!text) {
        warnings.push("DOCX contained no extractable text content.");
    }
    return { text, warnings };
}

/* -------------------------------------------------------------------------- */
/* PDF Stream Filter Decoders (ASCII85Decode, ASCIIHexDecode, FlateDecode)    */
/* -------------------------------------------------------------------------- */

function decodeAscii85(buffer) {
    const raw = buffer.toString("latin1");
    const endMarker = raw.indexOf("~>");
    const src = (endMarker === -1 ? raw : raw.slice(0, endMarker)).replace(/\s+/g, "");
    const out = [];

    for (let i = 0; i < src.length;) {
        if (src[i] === "z") {
            out.push(0, 0, 0, 0);
            i += 1;
            continue;
        }
        let chunk = src.slice(i, i + 5);
        const origLen = chunk.length;
        if (origLen < 2) break;
        if (origLen < 5) chunk = chunk.padEnd(5, "u");

        let val = 0;
        let valid = true;
        for (let j = 0; j < 5; j++) {
            const code = chunk.charCodeAt(j);
            if (code < 33 || code > 117) {
                valid = false;
                break;
            }
            val = val * 85 + (code - 33);
        }
        if (!valid) break;

        const bytes = [
            (val >>> 24) & 0xff,
            (val >>> 16) & 0xff,
            (val >>> 8) & 0xff,
            val & 0xff
        ];
        const emit = origLen === 5 ? 4 : origLen - 1;
        for (let k = 0; k < emit; k++) out.push(bytes[k]);
        if (out.length > MAX_UNCOMPRESSED_BYTES) {
            throw new Error("ASCII85 stream exceeded safety limit");
        }
        i += origLen;
    }

    return Buffer.from(out);
}

function decodeAsciiHex(buffer) {
    const raw = buffer.toString("latin1");
    const endMarker = raw.indexOf(">");
    const cleaned = (endMarker === -1 ? raw : raw.slice(0, endMarker)).replace(/[^0-9a-fA-F]/g, "");
    const padded = cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
    return Buffer.from(padded, "hex");
}

function extractFiltersFromDict(dictText) {
    if (!dictText) return [];
    const arrayMatch = dictText.match(/\/Filter\s*\[([^\]]+)\]/);
    if (arrayMatch) {
        return arrayMatch[1].match(/\/[A-Za-z0-9]+/g)?.map((f) => f.slice(1)) || [];
    }
    const singleMatch = dictText.match(/\/Filter\s*\/([A-Za-z0-9]+)/);
    return singleMatch ? [singleMatch[1]] : [];
}

function findPrecedingDict(rawLatin, streamKeywordIndex) {
    const dictEnd = rawLatin.lastIndexOf(">>", streamKeywordIndex);
    if (dictEnd === -1) return "";
    // Walk backwards safely up to 2048 chars handling nested << >>
    const searchFloor = Math.max(0, dictEnd - 2048);
    let depth = 1;
    let pos = dictEnd - 1;
    while (pos >= searchFloor && depth > 0) {
        if (rawLatin[pos] === ">" && rawLatin[pos - 1] === ">") {
            depth++;
            pos -= 2;
            continue;
        }
        if (rawLatin[pos] === "<" && rawLatin[pos - 1] === "<") {
            depth--;
            if (depth === 0) {
                return rawLatin.slice(pos - 1, dictEnd + 2);
            }
            pos -= 2;
            continue;
        }
        pos--;
    }
    return rawLatin.slice(Math.max(0, dictEnd - 400), dictEnd + 2);
}

function applyStreamFilters(streamBytes, filters) {
    let data = streamBytes;
    for (const filter of filters) {
        if (filter === "ASCII85Decode" || filter === "A85") {
            data = decodeAscii85(data);
        } else if (filter === "ASCIIHexDecode" || filter === "AHx") {
            data = decodeAsciiHex(data);
        } else if (filter === "FlateDecode" || filter === "Fl") {
            try {
                data = zlib.inflateSync(data, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
            } catch {
                data = zlib.inflateRawSync(data, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
            }
        } else {
            return null; // Unsupported binary/image filter (e.g., DCTDecode, JPXDecode)
        }
        if (data.length > MAX_UNCOMPRESSED_BYTES) {
            throw new Error("PDF stream exceeded safety limit");
        }
    }
    return data;
}

/* -------------------------------------------------------------------------- */
/* Pure Node.js PDF Text Extractor                                            */
/* -------------------------------------------------------------------------- */

function decodePdfLiteralString(raw) {
    let out = "";
    for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (ch === "\\" && i + 1 < raw.length) {
            const next = raw[i + 1];
            if (next === "n") { out += "\n"; i++; }
            else if (next === "r") { out += "\r"; i++; }
            else if (next === "t") { out += "\t"; i++; }
            else if (next === "b") { out += "\b"; i++; }
            else if (next === "f") { out += "\f"; i++; }
            else if (next === "(" || next === ")" || next === "\\") { out += next; i++; }
            else if (/[0-7]/.test(next)) {
                let octal = next;
                if (i + 2 < raw.length && /[0-7]/.test(raw[i + 2])) octal += raw[i + 2];
                if (i + 3 < raw.length && /[0-7]/.test(raw[i + 3])) octal += raw[i + 3];
                out += String.fromCharCode(parseInt(octal, 8));
                i += octal.length;
            } else if (next === "\n" || next === "\r") {
                if (next === "\r" && raw[i + 2] === "\n") i += 2;
                else i++;
            } else {
                out += next;
                i++;
            }
        } else {
            out += ch;
        }
    }
    return out;
}

function decodePdfHexString(hex) {
    const cleaned = hex.replace(/[^0-9a-fA-F]/g, "");
    if (!cleaned) return "";
    const padded = cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
    const bytes = Buffer.from(padded, "hex");
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        let out = "";
        for (let i = 2; i + 1 < bytes.length; i += 2) {
            out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
        }
        return out;
    }
    return bytes.toString("latin1");
}

function extractTextFromPdfContentStream(streamText) {
    const fragments = [];
    const btBlocks = streamText.match(/\bBT\b[\s\S]*?\bET\b/g) || [];
    if (btBlocks.length === 0) return "";

    for (const block of btBlocks) {
        let i = 0;
        let currentLine = "";

        while (i < block.length) {
            const ch = block[i];

            if (ch === "(") {
                let depth = 1;
                let j = i + 1;
                let raw = "";
                while (j < block.length && depth > 0) {
                    if (block[j] === "\\" && j + 1 < block.length) {
                        raw += block[j] + block[j + 1];
                        j += 2;
                        continue;
                    }
                    if (block[j] === "(") depth++;
                    else if (block[j] === ")") {
                        depth--;
                        if (depth === 0) break;
                    }
                    raw += block[j];
                    j++;
                }
                currentLine += decodePdfLiteralString(raw);
                i = j + 1;
                continue;
            }

            if (ch === "<" && block[i + 1] !== "<") {
                const closeIdx = block.indexOf(">", i + 1);
                if (closeIdx !== -1) {
                    currentLine += decodePdfHexString(block.slice(i + 1, closeIdx));
                    i = closeIdx + 1;
                    continue;
                }
            }

            // Negative kerning numbers in TJ arrays represent word spacing
            if (ch === "-" && /\d/.test(block[i + 1] || "")) {
                const match = block.slice(i).match(/^-(\d+(\.\d+)?)/);
                if (match && Number(match[1]) >= 120 && !currentLine.endsWith(" ")) {
                    currentLine += " ";
                }
                i += match ? match[0].length : 1;
                continue;
            }

            if (
                ch === "T" &&
                (block[i + 1] === "d" || block[i + 1] === "D" || block[i + 1] === "*" || block[i + 1] === "m") &&
                (i === 0 || !/[A-Za-z]/.test(block[i - 1])) &&
                (i + 2 >= block.length || !/[A-Za-z]/.test(block[i + 2]))
            ) {
                if (currentLine.trim()) {
                    fragments.push(currentLine.trim());
                    currentLine = "";
                }
                i += 2;
                continue;
            }

            if (ch === "'" || ch === "\"") {
                if (currentLine.trim()) {
                    fragments.push(currentLine.trim());
                    currentLine = "";
                }
                i++;
                continue;
            }

            i++;
        }

        if (currentLine.trim()) {
            fragments.push(currentLine.trim());
        }
    }

    return fragments.join("\n");
}

function extractTextFromPdfBuffer(buffer) {
    const warnings = [];
    const rawLatin = buffer.toString("latin1");
    const chunks = [];
    const seenFilters = new Set();

    const streamRegex = /stream(?:\r\n|\n|\r)([\s\S]*?)(?:\r\n|\n|\r)?endstream/g;
    let match;
    let totalDecoded = 0;

    while ((match = streamRegex.exec(rawLatin)) !== null) {
        const dictText = findPrecedingDict(rawLatin, match.index);
        if (/\/Subtype\s*\/Image\b/i.test(dictText)) continue;

        const filters = extractFiltersFromDict(dictText);
        filters.forEach((f) => seenFilters.add(f));

        const streamBytes = Buffer.from(match[1], "latin1");
        let decoded = streamBytes;

        if (filters.length > 0) {
            try {
                decoded = applyStreamFilters(streamBytes, filters);
            } catch {
                warnings.push(`Skipped a PDF stream that failed ${filters.join(" + ")} decoding.`);
                continue;
            }
            if (!decoded) continue;
        }

        totalDecoded += decoded.length;
        if (totalDecoded > MAX_UNCOMPRESSED_BYTES) {
            warnings.push("PDF exceeded decompression safety cap; partial text extracted.");
            break;
        }

        const text = extractTextFromPdfContentStream(decoded.toString("latin1"));
        if (text && text.trim()) {
            chunks.push(text.trim());
        }
    }

    const combined = normalizeExtractedText(chunks.join("\n"));
    const wordCount = combined ? combined.split(/\s+/).filter(Boolean).length : 0;

    if (wordCount === 0) {
        warnings.push(
            "No selectable text was found in this PDF. It may be scanned/image-only or use an unsupported font encoding."
        );
    }

    return {
        text: combined,
        warnings,
        filtersDetected: Array.from(seenFilters),
        wordCount
    };
}

/* -------------------------------------------------------------------------- */
/* Optional Local OCR Fallback (Tesseract + Poppler pdftoppm)                 */
/* -------------------------------------------------------------------------- */

async function isBinaryAvailable(binaryName) {
    try {
        await execFileAsync(binaryName, ["-v"], { timeout: 3000 });
        return true;
    } catch (err) {
        // tesseract -v writes to stdout; pdftoppm -v exits 0 or writes to stderr
        if (err && err.code !== "ENOENT" && err.code !== "EACCES") {
            return true;
        }
        return false;
    }
}

async function tryLocalOcrOnPdfBuffer(buffer) {
    if (buffer.length > OCR_MAX_BUFFER_BYTES) {
        return {
            available: false,
            text: "",
            warnings: ["PDF exceeds the 5 MB OCR safety limit."]
        };
    }

    const [hasTesseract, hasPdftoppm] = await Promise.all([
        isBinaryAvailable("tesseract"),
        isBinaryAvailable("pdftoppm")
    ]);

    if (!hasTesseract || !hasPdftoppm) {
        return {
            available: false,
            text: "",
            warnings: [
                "OCR fallback is not configured on this server (missing Tesseract OCR / Poppler pdftoppm or internal FastAPI OCR service)."
            ]
        };
    }

    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "talentiq-ocr-"));
    try {
        const pdfPath = path.join(tempDir, "input.pdf");
        const pagePrefix = path.join(tempDir, "page");
        await fsp.writeFile(pdfPath, buffer);

        await execFileAsync(
            "pdftoppm",
            ["-png", "-r", "200", "-f", "1", "-l", String(OCR_MAX_PAGES), pdfPath, pagePrefix],
            { timeout: OCR_TIMEOUT_MS }
        );

        const files = (await fsp.readdir(tempDir))
            .filter((f) => f.startsWith("page-") && f.endsWith(".png"))
            .sort();

        if (files.length === 0) {
            return {
                available: true,
                text: "",
                warnings: ["OCR could not render readable pages from this PDF."]
            };
        }

        const texts = [];
        for (const imgFile of files.slice(0, OCR_MAX_PAGES)) {
            const imgPath = path.join(tempDir, imgFile);
            const { stdout } = await execFileAsync(
                "tesseract",
                [imgPath, "stdout", "-l", "eng", "--psm", "3"],
                { timeout: OCR_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }
            );
            if (stdout && stdout.trim()) {
                texts.push(stdout.trim());
            }
        }

        const combined = normalizeExtractedText(texts.join("\n"));
        const warnings = [];
        const words = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
        if (words > 0 && words < 25) {
            warnings.push("OCR extracted limited text; scan resolution or layout quality may affect accuracy.");
        }
        if (words === 0) {
            warnings.push("OCR completed but detected no readable English text in the PDF pages.");
        }

        return {
            available: true,
            text: combined,
            warnings
        };
    } catch (err) {
        logger.warn("Local OCR fallback failed", { reason: err?.code || err?.message || "unknown" });
        return {
            available: true,
            text: "",
            warnings: ["OCR processing failed safely on this PDF. Try uploading a cleaner scan or text-based PDF/DOCX."]
        };
    } finally {
        await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}

/* -------------------------------------------------------------------------- */
/* Skill & Section Extraction                                                 */
/* -------------------------------------------------------------------------- */

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildAliasPattern(alias) {
    const escaped = escapeRegex(alias);
    const startsWithWord = /[a-zA-Z0-9]/.test(alias[0]);
    const endsWithWord = /[a-zA-Z0-9]/.test(alias[alias.length - 1]);
    const prefix = startsWithWord ? "(?<![a-zA-Z0-9_])" : "";
    const suffix = endsWithWord ? "(?![a-zA-Z0-9_+#])" : "";
    return new RegExp(`${prefix}${escaped}${suffix}`, "i");
}

const COMPILED_SKILL_PATTERNS = SKILL_TAXONOMY.map((entry) => ({
    canonical: entry.canonical,
    patterns: [entry.canonical, ...entry.aliases].map(buildAliasPattern)
}));

function extractSkillsFromText(text) {
    const source = String(text || "");
    if (!source.trim()) return [];

    const found = new Set();
    for (const entry of COMPILED_SKILL_PATTERNS) {
        if (entry.patterns.some((pattern) => pattern.test(source))) {
            found.add(entry.canonical);
        }
    }
    return Array.from(found);
}

const SECTION_PATTERNS = [
    { key: "skills", regex: /^(?:technical\s+)?(?:skills|technologies|tech\s+stack|core\s+competencies|tools(?:\s*&\s*technologies)?)\s*:?$/i },
    { key: "experience", regex: /^(?:work\s+|professional\s+)?(?:experience|employment|career\s+history|internships?)\s*:?$/i },
    { key: "projects", regex: /^(?:selected\s+|personal\s+|academic\s+|key\s+)?projects?\s*:?$/i },
    { key: "education", regex: /^(?:education|academic\s+background|academics|qualifications)\s*:?$/i },
    { key: "certifications", regex: /^(?:certifications?|licenses?(?:\s*&\s*certifications?)?|courses?)\s*:?$/i },
    { key: "achievements", regex: /^(?:achievements?|awards?|honors?|accomplishments?)\s*:?$/i },
    { key: "summary", regex: /^(?:summary|objective|profile|about\s+me)\s*:?$/i }
];

function splitIntoSections(text) {
    const sections = {
        general: [],
        summary: [],
        skills: [],
        experience: [],
        projects: [],
        education: [],
        certifications: [],
        achievements: []
    };

    const lines = String(text || "")
        .split("\n")
        .map((line) => line.replace(/^[•●▪◦\-*]\s*/, "").trim())
        .filter(Boolean);

    let current = "general";

    for (const line of lines) {
        const inlineMatch = line.match(/^([A-Za-z &/]{3,35}):\s+(.+)$/);
        if (inlineMatch) {
            const matchedSection = SECTION_PATTERNS.find((s) => s.regex.test(inlineMatch[1].trim()));
            if (matchedSection) {
                current = matchedSection.key;
                sections[current].push(inlineMatch[2].trim());
                continue;
            }
        }

        if (line.length <= 42) {
            const matchedSection = SECTION_PATTERNS.find((s) => s.regex.test(line));
            if (matchedSection) {
                current = matchedSection.key;
                continue;
            }
        }

        sections[current].push(line);
    }

    return sections;
}

const DATE_RANGE_REGEX = /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*(?:[-–—]|to)\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current)/i;

function parseExperienceLines(lines) {
    if (!lines.length) return [];
    const items = [];
    let current = null;

    for (const line of lines.slice(0, 40)) {
        const hasDate = DATE_RANGE_REGEX.test(line);
        if (hasDate || (!current && line.length <= 95)) {
            if (current) items.push(current);
            const dateMatch = line.match(DATE_RANGE_REGEX);
            const period = dateMatch ? dateMatch[0] : "";
            const headerWithoutDate = dateMatch
                ? line.replace(dateMatch[0], "").replace(/[|•–—-]\s*$/, "").trim()
                : line;
            const splitParts = headerWithoutDate
                .split(/\s+(?:at|@|\|)\s+|\s+[–—-]\s+/i)
                .map((p) => p.trim())
                .filter(Boolean);
            current = {
                title: splitParts[0] || headerWithoutDate || "Experience Entry",
                company: splitParts[1] || "",
                period,
                highlights: []
            };
        } else if (current && current.highlights.length < 4) {
            current.highlights.push(line.slice(0, 260));
        }
    }
    if (current) items.push(current);
    return items.slice(0, 8);
}

function parseProjectLines(lines) {
    if (!lines.length) return [];
    const items = [];
    for (let i = 0; i < Math.min(lines.length, 30); i++) {
        const line = lines[i];
        const parts = line.split(/[:|–—-]\s+/, 2);
        const name = (parts[0] || line).trim().slice(0, 120);
        const description = (parts[1] || "").trim().slice(0, 320);
        const technologies = extractSkillsFromText(line);

        if (items.length > 0 && name.length > 75 && !parts[1]) {
            const last = items[items.length - 1];
            last.description = `${last.description} ${line}`.trim().slice(0, 320);
            last.technologies = Array.from(new Set([...last.technologies, ...technologies]));
            continue;
        }

        items.push({ name, description, technologies });
        if (items.length >= 8) break;
    }
    return items;
}

function parseEducationLines(lines) {
    if (!lines.length) return [];
    const items = [];
    for (const line of lines.slice(0, 20)) {
        const dateMatch = line.match(DATE_RANGE_REGEX) || line.match(/\b(19|20)\d{2}\b/);
        const period = dateMatch ? dateMatch[0] : "";
        const cleaned = dateMatch
            ? line.replace(dateMatch[0], "").replace(/[|•–—-]\s*$/, "").trim()
            : line;
        const parts = cleaned.split(/\s*(?:\||–|—|,)\s*/).map((p) => p.trim()).filter(Boolean);
        items.push({
            degree: parts[0] || cleaned.slice(0, 120),
            institution: parts[1] || "",
            period,
            details: parts.slice(2).join(", ").slice(0, 200)
        });
        if (items.length >= 6) break;
    }
    return items;
}

function structureResumeText(rawText, initialWarnings = []) {
    const text = normalizeExtractedText(rawText);
    const warnings = [...initialWarnings];

    const sections = splitIntoSections(text);
    const skillsFromFullText = extractSkillsFromText(text);

    const explicitSkills = new Set(skillsFromFullText);
    for (const line of sections.skills) {
        const tokens = line
            .split(/[,|•;/()]+/)
            .map((t) => t.trim())
            .filter((t) => t.length >= 2 && t.length <= 60);
        for (const token of tokens) {
            for (const matched of extractSkillsFromText(token)) {
                if (explicitSkills.size < 60) {
                    explicitSkills.add(matched);
                }
            }
        }
    }

    const words = text ? text.split(/\s+/).filter(Boolean) : [];

    return {
        extractedData: {
            wordCount: words.length,
            characterCount: text.length,
            skills: Array.from(explicitSkills),
            experience: parseExperienceLines(sections.experience),
            projects: parseProjectLines(sections.projects),
            education: parseEducationLines(sections.education),
            certifications: sections.certifications.slice(0, 10).map((c) => c.slice(0, 180)),
            achievements: sections.achievements.slice(0, 10).map((a) => a.slice(0, 220))
        },
        warnings
    };
}

/* -------------------------------------------------------------------------- */
/* Optional Internal FastAPI ML / OCR Service Delegation                      */
/* -------------------------------------------------------------------------- */

async function tryParseWithMlService(buffer, { mimeType, originalFilename, enableOcr = false }) {
    const baseUrl = process.env.ML_SERVICE_URL;
    if (!baseUrl) return null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ML_SERVICE_TIMEOUT_MS);

    try {
        const url = `${baseUrl.replace(/\/+$/, "")}/internal/v1/resumes/parse`;
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(process.env.ML_SERVICE_API_KEY
                    ? { "X-Internal-API-Key": process.env.ML_SERVICE_API_KEY }
                    : {})
            },
            body: JSON.stringify({
                filename: originalFilename,
                mime_type: mimeType,
                content_base64: buffer.toString("base64"),
                enable_ocr: enableOcr
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            return null;
        }

        const payload = await response.json();
        if (!payload || !payload.extracted_data) {
            return null;
        }

        const isOcr = payload.parser_source === "ocr_parser";
        return {
            parserSource: isOcr ? "ocr_parser" : "ml_service",
            ocrAttempted: Boolean(payload.ocr_attempted),
            ocrAvailable: payload.ocr_available ?? null,
            extractedData: {
                wordCount: payload.extracted_data.word_count || 0,
                characterCount: payload.extracted_data.character_count || 0,
                skills: Array.isArray(payload.extracted_data.skills)
                    ? Array.from(new Set(payload.extracted_data.skills.map(canonicalizeSkill).filter(Boolean)))
                    : [],
                experience: payload.extracted_data.experience || [],
                projects: payload.extracted_data.projects || [],
                education: payload.extracted_data.education || [],
                certifications: payload.extracted_data.certifications || [],
                achievements: payload.extracted_data.achievements || []
            },
            warnings: Array.isArray(payload.warnings) ? payload.warnings : []
        };
    } catch (err) {
        logger.debug("Internal ML service unavailable; falling back to Node parser", {
            reason: err && err.name === "AbortError" ? "timeout" : "unreachable"
        });
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

/* -------------------------------------------------------------------------- */
/* Public Parser Entrypoint                                                   */
/* -------------------------------------------------------------------------- */

async function parseResumeBuffer(
    buffer,
    { mimeType, originalFilename = "resume", forceOcr = false } = {}
) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw AppError.badRequest("Resume file content is empty", undefined, "RESUME_EMPTY");
    }

    const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    // 1. Optional internal FastAPI ML / OCR service
    const mlResult = await tryParseWithMlService(buffer, {
        mimeType,
        originalFilename,
        enableOcr: true
    });
    if (mlResult && (mlResult.extractedData.wordCount > 0 || !forceOcr)) {
        const status =
            mlResult.extractedData.wordCount === 0
                ? "ocr_required"
                : mlResult.extractedData.wordCount < OCR_MIN_WORDS_THRESHOLD
                    ? "partial"
                    : "completed";
        return {
            ...mlResult,
            processingStatus: status
        };
    }

    // 2. Built-in pure Node.js PDF / DOCX extractor
    let rawResult;
    if (mimeType === "application/pdf") {
        rawResult = extractTextFromPdfBuffer(buffer);
    } else if (mimeType === docxMime) {
        rawResult = extractTextFromDocxBuffer(buffer);
    } else {
        throw AppError.badRequest(
            "Unsupported file type for resume parsing. Only PDF and DOCX are supported.",
            undefined,
            "UNSUPPORTED_RESUME_TYPE"
        );
    }

    let parserSource = "node_parser";
    let ocrAttempted = false;
    let ocrAvailable = null;
    let finalText = rawResult.text;
    let finalWarnings = [...rawResult.warnings];

    const initialWords = finalText ? finalText.split(/\s+/).filter(Boolean).length : 0;

    // 3. Run OCR strictly as a fallback on scanned/insufficient-text PDFs (or explicit retry)
    if (mimeType === "application/pdf" && (forceOcr || initialWords < OCR_MIN_WORDS_THRESHOLD)) {
        ocrAttempted = true;
        const ocrRes = await tryLocalOcrOnPdfBuffer(buffer);
        ocrAvailable = ocrRes.available;

        if (ocrRes.text && ocrRes.text.split(/\s+/).filter(Boolean).length > initialWords) {
            finalText = ocrRes.text;
            parserSource = "ocr_parser";
            finalWarnings = ocrRes.warnings;
        } else {
            finalWarnings = Array.from(new Set([...finalWarnings, ...ocrRes.warnings]));
        }
    }

    const structured = structureResumeText(finalText, finalWarnings);
    let processingStatus;
    if (structured.extractedData.wordCount === 0) {
        processingStatus = mimeType === "application/pdf" ? "ocr_required" : "failed";
    } else if (structured.extractedData.wordCount < OCR_MIN_WORDS_THRESHOLD) {
        processingStatus = "partial";
    } else {
        processingStatus = "completed";
    }

    return {
        parserSource,
        processingStatus,
        ocrAttempted,
        ocrAvailable,
        extractedData: structured.extractedData,
        warnings: structured.warnings
    };
}

module.exports = {
    parseResumeBuffer,
    extractTextFromPdfBuffer,
    extractTextFromDocxBuffer,
    extractSkillsFromText,
    structureResumeText,
    decodeAscii85,
    decodeAsciiHex,
    applyStreamFilters
};
