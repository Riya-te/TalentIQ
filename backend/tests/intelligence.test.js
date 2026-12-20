const os = require("os");
const fs = require("fs/promises");
const path = require("path");
const zlib = require("zlib");

const mockUploadDir = path.join(os.tmpdir(), `talentiq-intel-test-${Date.now()}`);
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.STORAGE_PROVIDER = "local";
process.env.UPLOAD_DIR = mockUploadDir;
process.env.MAX_UPLOAD_MB = "1";
delete process.env.ML_SERVICE_URL;

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    profiles: new Map(),
    jobs: new Map(),
    resumes: new Map(),
    analyses: new Map(),
    roadmaps: new Map(),
    ytCache: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSameVal(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    return String(a) === String(b);
}

function mockMatches(doc, query = {}) {
    return Object.entries(query).every(([key, cond]) => {
        const val = doc[key];
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$gt" in cond) return val != null && new Date(val).getTime() > new Date(cond.$gt).getTime();
            if ("$gte" in cond) return val != null && new Date(val).getTime() >= new Date(cond.$gte).getTime();
        }
        return mockSameVal(val, cond);
    });
}

function mockWrapDoc(map, raw, hiddenFields = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const f of hiddenFields) delete obj[f];

    if (Array.isArray(obj.items)) {
        const items = obj.items.map((item) => ({ ...item }));
        items.id = (targetId) => items.find((i) => mockSameVal(i._id, targetId)) || null;
        obj.items = items;
    }

    obj.save = async function save() {
        const updated = {
            ...raw,
            ...this,
            updatedAt: new Date()
        };
        delete updated.save;
        delete updated.toJSON;
        delete updated.lean;
        if (Array.isArray(updated.items)) {
            updated.items = updated.items.map((i) => ({ ...i }));
        }
        map.set(String(updated._id), updated);
        Object.assign(this, updated);
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.lean;
        for (const f of hiddenFields) delete copy[f];
        return copy;
    };

    return obj;
}

function mockMakeQuery(map, single, query, hiddenFields = []) {
    let selectedFields = "";
    let sortObj = null;
    let skipN = 0;
    let limitN = null;

    const execute = async () => {
        let rows = Array.from(map.values()).filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[field, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => {
                const av = new Date(a[field] || 0).getTime();
                const bv = new Date(b[field] || 0).getTime();
                return dir < 0 ? bv - av : av - bv;
            });
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);

        const activeHidden = hiddenFields.filter((f) => !selectedFields.includes(`+${f}`));
        if (single) return rows[0] ? mockWrapDoc(map, rows[0], activeHidden) : null;
        return rows.map((r) => mockWrapDoc(map, r, activeHidden));
    };

    const q = {
        select(str) { selectedFields = String(str || ""); return q; },
        sort(s) { sortObj = s; return q; },
        skip(n) { skipN = n; return q; },
        limit(n) { limitN = n; return q; },
        lean: () => execute(),
        then: (resolve, reject) => execute().then(resolve, reject)
    };
    return q;
}

jest.mock("../src/models/User", () => ({
    User: {
        findById: (id) => mockMakeQuery(mockStore.users, true, { _id: id }, ["passwordHash"])
    }
}));

jest.mock("../src/models/Organization", () => ({
    Organization: {
        findById: (id) => mockMakeQuery(mockStore.orgs, true, { _id: id })
    }
}));

jest.mock("../src/models/CandidateProfile", () => ({
    CandidateProfile: {
        findOne: (q) => mockMakeQuery(mockStore.profiles, true, q)
    },
    calculateProfileCompletion: () => 50
}));

jest.mock("../src/models/Job", () => ({
    ...jest.requireActual("../src/models/Job"),
    Job: {
        find: (q) => mockMakeQuery(mockStore.jobs, false, q),
        findOne: (q) => mockMakeQuery(mockStore.jobs, true, q)
    }
}));

jest.mock("../src/models/Application", () => ({
    ...jest.requireActual("../src/models/Application"),
    Application: {
        findOne: () => ({ select: async () => null })
    }
}));

jest.mock("../src/models/Resume", () => ({
    STORAGE_PROVIDERS: ["local", "s3"],
    ALLOWED_RESUME_MIME_TYPES: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ],
    Resume: {
        create: async (data) => {
            const doc = { _id: mockNewOid(), ...data, createdAt: new Date(), updatedAt: new Date() };
            mockStore.resumes.set(String(doc._id), doc);
            return mockWrapDoc(mockStore.resumes, doc, ["storageKey", "checksumSha256"]);
        },
        updateMany: async () => ({ modifiedCount: 0 }),
        findById: (id) => mockMakeQuery(mockStore.resumes, true, { _id: id }, ["storageKey", "checksumSha256"]),
        findOne: (q) => mockMakeQuery(mockStore.resumes, true, q, ["storageKey", "checksumSha256"])
    }
}));

jest.mock("../src/models/ResumeAnalysis", () => ({
    ResumeAnalysis: {
        create: async (data) => {
            const doc = { _id: mockNewOid(), ...data, createdAt: new Date(), updatedAt: new Date() };
            mockStore.analyses.set(String(doc._id), doc);
            return mockWrapDoc(mockStore.analyses, doc);
        },
        findById: (id) => mockMakeQuery(mockStore.analyses, true, { _id: id }),
        findOne: (q) => mockMakeQuery(mockStore.analyses, true, q),
        find: (q) => mockMakeQuery(mockStore.analyses, false, q),
        countDocuments: async (q) => Array.from(mockStore.analyses.values()).filter((d) => mockMatches(d, q)).length
    }
}));

jest.mock("../src/models/LearningRoadmap", () => ({
    ROADMAP_STATUSES: ["not_started", "learning", "completed"],
    ROADMAP_PRIORITIES: ["high", "medium", "low"],
    LearningRoadmap: {
        create: async (data) => {
            const doc = {
                _id: mockNewOid(),
                ...data,
                items: (data.items || []).map((item) => ({ _id: mockNewOid(), ...item })),
                createdAt: new Date(),
                updatedAt: new Date()
            };
            mockStore.roadmaps.set(String(doc._id), doc);
            return mockWrapDoc(mockStore.roadmaps, doc);
        },
        findById: (id) => mockMakeQuery(mockStore.roadmaps, true, { _id: id }),
        findOne: (q) => mockMakeQuery(mockStore.roadmaps, true, q),
        find: (q) => mockMakeQuery(mockStore.roadmaps, false, q)
    }
}));

jest.mock("../src/models/YoutubeCache", () => ({
    YoutubeCache: {
        findOne: (q) => mockMakeQuery(mockStore.ytCache, true, q),
        findOneAndUpdate: async (filter, update) => {
            const existing = Array.from(mockStore.ytCache.values()).find((d) => mockMatches(d, filter));
            const doc = {
                _id: existing ? existing._id : mockNewOid(),
                ...(existing || {}),
                ...(update.$set || {})
            };
            mockStore.ytCache.set(String(doc._id), doc);
            return doc;
        }
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { resetStorageProvider } = require("../src/services/storage.service");
const {
    parseResumeBuffer,
    extractSkillsFromText
} = require("../src/services/resumeParser.service");
const { computeSkillGapAnalysis } = require("../src/services/skillGap.service");
const {
    sanitizeLearningTopic,
    searchLearningVideos,
    clearMemoryCache
} = require("../src/services/youtube.service");

/* -------------------------------------------------------------------------- */
/* Synthetic PDF & DOCX Fixture Builders                                      */
/* -------------------------------------------------------------------------- */

function buildSyntheticPdf(lines, { compress = false } = {}) {
    const contentLines = ["BT", "/F1 12 Tf"];
    for (const line of lines) {
        const escaped = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
        contentLines.push(`(${escaped}) Tj T*`);
    }
    contentLines.push("ET");
    const rawStream = Buffer.from(contentLines.join("\n"), "latin1");
    const streamData = compress ? zlib.deflateSync(rawStream) : rawStream;
    const filter = compress ? "/Filter /FlateDecode " : "";

    const parts = [
        Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n", "latin1"),
        Buffer.from(`2 0 obj << ${filter}/Length ${streamData.length} >>\nstream\n`, "latin1"),
        streamData,
        Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1")
    ];
    return Buffer.concat(parts);
}

function encodeAscii85(buffer) {
    let out = "";
    for (let i = 0; i < buffer.length; i += 4) {
        const remaining = buffer.length - i;
        let val = 0;
        for (let j = 0; j < 4; j++) {
            val = (val * 256) + (j < remaining ? buffer[i + j] : 0);
        }
        if (remaining === 4 && val === 0) {
            out += "z";
            continue;
        }
        const digits = [];
        for (let k = 0; k < 5; k++) {
            digits.unshift(String.fromCharCode((val % 85) + 33));
            val = Math.floor(val / 85);
        }
        out += digits.slice(0, remaining + 1).join("");
    }
    return Buffer.from(`${out}~>`, "latin1");
}

function buildAscii85FlatePdf(lines) {
    const contentLines = ["BT", "/F1 12 Tf"];
    for (const line of lines) {
        const escaped = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
        contentLines.push(`(${escaped}) Tj T*`);
    }
    contentLines.push("ET");
    const rawStream = Buffer.from(contentLines.join("\n"), "latin1");
    const encoded = encodeAscii85(zlib.deflateSync(rawStream));
    return Buffer.concat([
        Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n", "latin1"),
        Buffer.from(`2 0 obj << /Filter [ /ASCII85Decode /FlateDecode ] /Length ${encoded.length} >>\nstream\n`, "latin1"),
        encoded,
        Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1")
    ]);
}

function buildScannedImageOnlyPdf() {
    const imgBytes = Buffer.alloc(64, 0xff);
    return Buffer.concat([
        Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n", "latin1"),
        Buffer.from(`2 0 obj << /Type /XObject /Subtype /Image /Width 8 /Height 8 /Length ${imgBytes.length} >>\nstream\n`, "latin1"),
        imgBytes,
        Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1")
    ]);
}

function buildZipEntry(filename, contentBuffer) {
    const nameBuf = Buffer.from(filename, "utf8");
    const compressed = zlib.deflateRawSync(contentBuffer);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); // local file header sig
    header.writeUInt16LE(20, 4); // version needed
    header.writeUInt16LE(0, 6); // flags
    header.writeUInt16LE(8, 8); // DEFLATE
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(0, 12);
    header.writeUInt32LE(0, 14); // crc (not checked by parser)
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(contentBuffer.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    return Buffer.concat([header, nameBuf, compressed]);
}

function buildSyntheticDocx(paragraphs) {
    const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>`;
    const docXml =
        `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>` +
        paragraphs
            .map((p) => `<w:p><w:r><w:t>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</w:t></w:r></w:p>`)
            .join("") +
        `</w:body></w:document>`;

    return Buffer.concat([
        buildZipEntry("[Content_Types].xml", Buffer.from(contentTypes, "utf8")),
        buildZipEntry("word/document.xml", Buffer.from(docXml, "utf8"))
    ]);
}

/* -------------------------------------------------------------------------- */
/* Test Lifecycle & Helpers                                                   */
/* -------------------------------------------------------------------------- */

let candidateA;
let candidateB;
let recruiter;
let tokenA;
let tokenB;
let tokenRecruiter;
let publishedJob;

function makeUser(role, email, fullName, orgId = null) {
    const user = {
        _id: mockNewOid(),
        role,
        email,
        fullName,
        organizationId: orgId,
        status: "active",
        tokenVersion: 0,
        passwordHash: "hashed-secret"
    };
    mockStore.users.set(String(user._id), user);
    return user;
}

beforeEach(() => {
    mockStore.orgs.clear();
    mockStore.users.clear();
    mockStore.profiles.clear();
    mockStore.jobs.clear();
    mockStore.resumes.clear();
    mockStore.analyses.clear();
    mockStore.roadmaps.clear();
    mockStore.ytCache.clear();
    clearMemoryCache();
    resetStorageProvider();

    const org = { _id: mockNewOid(), name: "Acme Corp", slug: "acme-corp", status: "active" };
    mockStore.orgs.set(String(org._id), org);

    candidateA = makeUser("candidate", "alice@example.com", "Alice Candidate");
    candidateB = makeUser("candidate", "bob@example.com", "Bob Candidate");
    recruiter = makeUser("recruiter", "rec@org.com", "Recruiter User", org._id);

    tokenA = signAccessToken(candidateA);
    tokenB = signAccessToken(candidateB);
    tokenRecruiter = signAccessToken(recruiter);

    mockStore.profiles.set(String(mockNewOid()), {
        _id: mockNewOid(),
        userId: candidateA._id,
        skills: ["Tailwind CSS"]
    });

    publishedJob = {
        _id: mockNewOid(),
        title: "Platform Backend Engineer",
        location: "Remote",
        employmentType: "full_time",
        workplaceType: "remote",
        experienceLevel: "mid",
        status: "published",
        requiredSkills: ["Node.js", "PostgreSQL", "Docker", "REST API"],
        preferredSkills: ["Kubernetes", "Redis"]
    };
    mockStore.jobs.set(String(publishedJob._id), publishedJob);
});

afterAll(async () => {
    await fs.rm(mockUploadDir, { recursive: true, force: true }).catch(() => {});
});

/* -------------------------------------------------------------------------- */
/* Unit Tests: Parsing, Skill Extraction, Gap Analysis & YouTube Safety       */
/* -------------------------------------------------------------------------- */

describe("Resume parsing & skill extraction", () => {
    test("parses uncompressed and FlateDecode PDF resume buffers", async () => {
        const lines = [
            "Alice Developer",
            "Skills",
            "JavaScript, React, nodejs, MongoDB, Express, C++, CI/CD",
            "Experience",
            "Backend Intern at Acme Corp | Jan 2024 - Jun 2024",
            "Built REST API endpoints and Jest tests",
            "Projects",
            "TalentIQ: Recruitment platform using React and Node.js",
            "Education",
            "B.Tech Computer Science, State University, 2022 - 2026",
            "Certifications",
            "AWS Cloud Practitioner",
            "Achievements",
            "Winner of Campus Hackathon 2025"
        ];

        const plainPdf = buildSyntheticPdf(lines, { compress: false });
        const compressedPdf = buildSyntheticPdf(lines, { compress: true });

        for (const buf of [plainPdf, compressedPdf]) {
            const parsed = await parseResumeBuffer(buf, {
                mimeType: "application/pdf",
                originalFilename: "resume.pdf"
            });

            expect(parsed.parserSource).toBe("node_parser");
            expect(parsed.processingStatus).toBe("completed");
            expect(parsed.extractedData.skills).toEqual(
                expect.arrayContaining(["JavaScript", "React", "Node.js", "MongoDB", "Express.js", "C++", "CI/CD"])
            );
            expect(parsed.extractedData.experience.length).toBeGreaterThanOrEqual(1);
            expect(parsed.extractedData.projects.length).toBeGreaterThanOrEqual(1);
            expect(parsed.extractedData.education.length).toBeGreaterThanOrEqual(1);
            expect(parsed.extractedData.certifications.length).toBeGreaterThanOrEqual(1);
            expect(parsed.extractedData.achievements.length).toBeGreaterThanOrEqual(1);
        }
    });

    test("parses valid synthetic DOCX archive cleanly", async () => {
        const docxBuf = buildSyntheticDocx([
            "Skills",
            "Python, FastAPI, Docker, k8s, SQL, pytest",
            "Projects",
            "ML Matcher: TF-IDF resume scoring & ranking pipeline",
            "Education",
            "B.Tech CSE, 2026"
        ]);

        const parsed = await parseResumeBuffer(docxBuf, {
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            originalFilename: "resume.docx"
        });

        expect(parsed.processingStatus).toBe("completed");
        expect(parsed.extractedData.skills).toEqual(
            expect.arrayContaining(["Python", "FastAPI", "Docker", "Kubernetes", "SQL", "Pytest"])
        );
        expect(parsed.extractedData.projects.length).toBeGreaterThanOrEqual(1);
        expect(parsed.extractedData.education.length).toBeGreaterThanOrEqual(1);
    });

    test("normalizes skill aliases accurately without partial-word false positives", () => {
        const found = extractSkillsFromText("Strong JS, nodejs, postgres, and GitHub Actions experience");
        expect(found).toEqual(expect.arrayContaining(["JavaScript", "Node.js", "PostgreSQL", "CI/CD", "Git"]));
        expect(found).not.toContain("Java");
        expect(found).not.toContain("Go");
    });

    test("parses chained [ /ASCII85Decode /FlateDecode ] ReportLab PDF and extracts clean DevOps skills", async () => {
        const pdfBuf = buildAscii85FlatePdf([
            "DevOps Engineer Resume",
            "Skills",
            "Infrastructure as Code: Terraform, Ansible",
            "Containers & Orchestration: Docker, K8s",
            "Cloud & CI/CD: AWS EC2, Jenkins, Continuous Integration and Continuous Delivery",
            "Monitoring & Observability: Prometheus, Grafana",
            "Operating Systems & Networking: Linux, Bash, Git, Networking"
        ]);

        const parsed = await parseResumeBuffer(pdfBuf, {
            mimeType: "application/pdf",
            originalFilename: "devops.pdf"
        });

        expect(parsed.parserSource).toBe("node_parser");
        expect(parsed.processingStatus).toBe("completed");
        expect(parsed.extractedData.wordCount).toBeGreaterThan(15);
        expect(parsed.extractedData.skills).toEqual(
            expect.arrayContaining([
                "Linux",
                "Git",
                "Docker",
                "CI/CD",
                "AWS",
                "Bash",
                "Networking",
                "Jenkins",
                "Kubernetes",
                "Terraform",
                "Ansible",
                "Prometheus",
                "Grafana"
            ])
        );
        // Ensure raw section category prefixes never leak as skill chips
        expect(parsed.extractedData.skills.some((s) => s.includes("Infrastructure as Code:"))).toBe(false);
        expect(parsed.extractedData.skills.some((s) => s.includes("Monitoring & Observability:"))).toBe(false);
    });

    test("handles scanned/image-only PDF safely with explicit ocr_required status instead of faking OCR success", async () => {
        const scannedBuf = buildScannedImageOnlyPdf();
        const parsed = await parseResumeBuffer(scannedBuf, {
            mimeType: "application/pdf",
            originalFilename: "scanned.pdf"
        });

        expect(parsed.processingStatus).toBe("ocr_required");
        expect(parsed.ocrAttempted).toBe(true);
        expect(parsed.extractedData.wordCount).toBe(0);
        expect(parsed.warnings.length).toBeGreaterThanOrEqual(1);
    });

    test("rejects corrupt DOCX buffers cleanly", async () => {
        await expect(
            parseResumeBuffer(Buffer.from("not-a-zip-docx-content"), {
                mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            })
        ).rejects.toMatchObject({ statusCode: 400 });
    });

    test("rejects unsupported MIME types", async () => {
        await expect(
            parseResumeBuffer(Buffer.from("hello"), { mimeType: "text/plain" })
        ).rejects.toMatchObject({ statusCode: 400 });
    });
});

describe("Skill gap analysis", () => {
    test("clearly distinguishes 'not found in resume' from confirmed lack of knowledge", () => {
        const result = computeSkillGapAnalysis({
            extractedSkills: ["JavaScript", "Node.js", "MongoDB"],
            profileSkills: ["React"],
            requiredSkills: ["JavaScript", "Node.js", "PostgreSQL", "Docker"],
            preferredSkills: ["React", "Redis"],
            roleTitle: "Backend Engineer"
        });

        expect(result.requiredCoverage).toEqual({ matched: 2, total: 4, percentage: 50 });
        expect(result.preferredCoverage).toEqual({ matched: 1, total: 2, percentage: 50 });
        expect(result.matchScore).toBe(50);

        const missingDocker = result.missingRequiredSkills.find((s) => s.skill === "Docker");
        expect(missingDocker).toBeDefined();
        expect(missingDocker.evidenceStatus).toBe("not_found_in_resume");
        expect(missingDocker.explanation.toLowerCase()).toContain("does not mean you lack");
        expect(result.summaryNote.toLowerCase()).toContain("does not confirm");
    });
});

describe("YouTube Data API v3 service", () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.YOUTUBE_API_KEY;

    afterEach(() => {
        global.fetch = originalFetch;
        if (originalKey === undefined) delete process.env.YOUTUBE_API_KEY;
        else process.env.YOUTUBE_API_KEY = originalKey;
    });

    test("rejects emails, phone numbers, URLs, and long resume prose from YouTube search", () => {
        expect(() => sanitizeLearningTopic("alice@example.com")).toThrow();
        expect(() => sanitizeLearningTopic("9876543210")).toThrow();
        expect(() => sanitizeLearningTopic("https://example.com/resume")).toThrow();
        expect(() =>
            sanitizeLearningTopic("Experienced software engineer who built scalable microservices and APIs")
        ).toThrow();
        expect(sanitizeLearningTopic("Docker")).toBe("Docker");
        expect(sanitizeLearningTopic("Node.js")).toBe("Node.js");
    });

    test("returns labeled search link fallback when YOUTUBE_API_KEY is missing", async () => {
        delete process.env.YOUTUBE_API_KEY;
        const result = await searchLearningVideos({ skill: "Docker", level: "beginner" });

        expect(result.source).toBe("search_link_fallback");
        expect(result.reason).toBe("API_KEY_NOT_CONFIGURED");
        expect(result.videos).toEqual([]);
        expect(result.fallbackSearchUrl).toContain("youtube.com/results?search_query=");
    });

    test("fetches real-shaped YouTube API results, hides API key, and caches repeat queries", async () => {
        process.env.YOUTUBE_API_KEY = "super-secret-yt-key-123";
        const fetchMock = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                items: [
                    {
                        id: { videoId: "abc123XYZ" },
                        snippet: {
                            title: "Docker Crash Course for Beginners",
                            channelTitle: "DevChannel",
                            description: "Learn Docker containers from scratch.",
                            publishedAt: "2025-01-10T00:00:00Z",
                            thumbnails: {
                                medium: { url: "https://i.ytimg.com/vi/abc123XYZ/mqdefault.jpg" }
                            }
                        }
                    }
                ]
            })
        });
        global.fetch = fetchMock;

        const first = await searchLearningVideos({ skill: "Docker", level: "beginner", maxResults: 3 });
        expect(first.source).toBe("youtube_api");
        expect(first.videos).toHaveLength(1);
        expect(first.videos[0].videoId).toBe("abc123XYZ");
        expect(first.videos[0].watchUrl).toBe("https://www.youtube.com/watch?v=abc123XYZ");
        expect(JSON.stringify(first)).not.toContain("super-secret-yt-key-123");

        // Second request hits cache without calling fetch again
        const second = await searchLearningVideos({ skill: "Docker", level: "beginner", maxResults: 3 });
        expect(second.source).toBe("youtube_cache");
        expect(second.cached).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test("handles YouTube quota exhaustion (403) and network failures gracefully", async () => {
        process.env.YOUTUBE_API_KEY = "test-yt-key";

        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 403,
            json: async () => ({
                error: { errors: [{ reason: "quotaExceeded" }] }
            })
        });

        const quotaRes = await searchLearningVideos({ skill: "Kubernetes", level: "beginner" });
        expect(quotaRes.source).toBe("search_link_fallback");
        expect(quotaRes.reason).toBe("QUOTA_EXCEEDED");
        expect(quotaRes.videos).toEqual([]);

        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 403,
            json: async () => ({
                error: { errors: [{ reason: "accessNotConfigured" }], message: "API disabled" }
            })
        });
        const disabledRes = await searchLearningVideos({ skill: "Terraform", level: "beginner" });
        expect(disabledRes.source).toBe("search_link_fallback");
        expect(disabledRes.reason).toBe("API_NOT_ENABLED");
        expect(disabledRes.videos).toEqual([]);

        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 400,
            json: async () => ({
                error: { errors: [{ reason: "keyInvalid" }], message: "Invalid key test-yt-key" }
            })
        });
        const invalidKeyRes = await searchLearningVideos({ skill: "Ansible", level: "beginner" });
        expect(invalidKeyRes.source).toBe("search_link_fallback");
        expect(invalidKeyRes.reason).toBe("API_KEY_INVALID_OR_RESTRICTED");
        expect(JSON.stringify(invalidKeyRes)).not.toContain("test-yt-key");

        global.fetch = jest.fn().mockRejectedValue(new Error("ECONNRESET"));
        const netRes = await searchLearningVideos({ skill: "Redis", level: "intermediate" });
        expect(netRes.source).toBe("search_link_fallback");
        expect(netRes.reason).toBe("YOUTUBE_API_UNAVAILABLE");
        expect(netRes.videos).toEqual([]);
    });
});

/* -------------------------------------------------------------------------- */
/* Integration Tests: Auth, RBAC, Ownership & Full API Workflow               */
/* -------------------------------------------------------------------------- */

describe("Resume Intelligence API endpoints", () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        global.fetch = originalFetch;
    });

    test("enforces authentication and candidate-only RBAC", async () => {
        const unauth = await request(app).get("/api/v1/intelligence/roles");
        expect(unauth.status).toBe(401);

        const recRes = await request(app)
            .get("/api/v1/intelligence/roles")
            .set("Authorization", `Bearer ${tokenRecruiter}`);
        expect(recRes.status).toBe(403);
    });

    test("uploads PDF, parses, analyzes against published TalentIQ job, blocks cross-user access, and tracks roadmap progress", async () => {
        delete process.env.YOUTUBE_API_KEY;

        const pdfBuf = buildSyntheticPdf([
            "Skills",
            "JavaScript, Node.js, REST API, Express.js, Git",
            "Projects",
            "API Gateway: Built REST API services in Node.js"
        ]);

        // 1. Candidate A uploads PDF resume
        const uploadRes = await request(app)
            .post("/api/v1/resumes")
            .set("Authorization", `Bearer ${tokenA}`)
            .attach("resume", pdfBuf, { filename: "alice.pdf", contentType: "application/pdf" });
        expect(uploadRes.status).toBe(201);
        const resumeId = uploadRes.body.data.resume._id;

        // 2. Candidate B cannot parse Candidate A's resume
        const crossParse = await request(app)
            .post("/api/v1/intelligence/parse")
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ resumeId });
        expect(crossParse.status).toBe(404);

        // 3. Candidate A parses own resume
        const parseRes = await request(app)
            .post("/api/v1/intelligence/parse")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ resumeId });
        expect(parseRes.status).toBe(201);
        expect(parseRes.body.data.analysis.extractedData.skills).toEqual(
            expect.arrayContaining(["JavaScript", "Node.js", "REST API", "Express.js", "Git"])
        );

        // 4. Malformed analyze payload rejected by Zod
        const badAnalyze = await request(app)
            .post("/api/v1/intelligence/analyze")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({});
        expect(badAnalyze.status).toBe(400);

        // 5. Analyze against actual published TalentIQ job listing
        const analyzeRes = await request(app)
            .post("/api/v1/intelligence/analyze")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ resumeId, jobId: String(publishedJob._id) });
        expect(analyzeRes.status).toBe(201);
        const analysis = analyzeRes.body.data.analysis;
        expect(analysis.targetRole.type).toBe("job_listing");
        expect(analysis.targetRole.title).toBe("Platform Backend Engineer");
        expect(analysis.skillGapAnalysis.missingRequiredSkills.map((s) => s.skill)).toEqual(
            expect.arrayContaining(["PostgreSQL", "Docker"])
        );

        // 6. Generate learning roadmap
        const roadmapRes = await request(app)
            .post("/api/v1/intelligence/roadmaps")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ analysisId: analysis._id, level: "beginner" });
        expect(roadmapRes.status).toBe(201);
        const roadmap = roadmapRes.body.data.roadmap;
        expect(roadmap.items.length).toBeGreaterThanOrEqual(2);
        const firstItemId = roadmap.items[0]._id;

        // 7. Candidate B cannot view or update Candidate A's roadmap
        const crossRoadmapRead = await request(app)
            .get(`/api/v1/intelligence/roadmaps/${roadmap._id}`)
            .set("Authorization", `Bearer ${tokenB}`);
        expect(crossRoadmapRead.status).toBe(404);

        const crossRoadmapPatch = await request(app)
            .patch(`/api/v1/intelligence/roadmaps/${roadmap._id}/items/${firstItemId}`)
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ status: "completed" });
        expect(crossRoadmapPatch.status).toBe(404);

        // 8. Invalid progress status rejected
        const badStatus = await request(app)
            .patch(`/api/v1/intelligence/roadmaps/${roadmap._id}/items/${firstItemId}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "mastered" });
        expect(badStatus.status).toBe(400);

        // 9. Candidate A updates own progress cleanly
        const patchRes = await request(app)
            .patch(`/api/v1/intelligence/roadmaps/${roadmap._id}/items/${firstItemId}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "learning", notes: "Watching Docker fundamentals" });
        expect(patchRes.status).toBe(200);
        const updatedItem = patchRes.body.data.roadmap.items.find((i) => i._id === firstItemId);
        expect(updatedItem.status).toBe("learning");
        expect(updatedItem.notes).toBe("Watching Docker fundamentals");

        // 10. YouTube proxy rejects unsafe PII query strings
        const piiYt = await request(app)
            .get("/api/v1/intelligence/youtube")
            .query({ skill: "alice@example.com" })
            .set("Authorization", `Bearer ${tokenA}`);
        expect(piiYt.status).toBe(400);
    });

    test("does not produce misleading 0% score or roadmap for unreadable scanned PDF", async () => {
        mockStore.profiles.clear();
        const scannedBuf = buildScannedImageOnlyPdf();

        const uploadRes = await request(app)
            .post("/api/v1/resumes")
            .set("Authorization", `Bearer ${tokenA}`)
            .attach("resume", scannedBuf, { filename: "scan.pdf", contentType: "application/pdf" });
        expect(uploadRes.status).toBe(201);
        const resumeId = uploadRes.body.data.resume._id;

        const analyzeRes = await request(app)
            .post("/api/v1/intelligence/analyze")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ resumeId, targetRoleKey: "devops-engineer", includeProfileSkills: false });
        expect(analyzeRes.status).toBe(201);
        const analysis = analyzeRes.body.data.analysis;
        expect(analysis.processingStatus).toBe("ocr_required");
        expect(analysis.analysisMode).toBe("parsed_only");
        expect(analysis.skillGapAnalysis?.matchScore ?? null).toBeNull();

        const roadmapRes = await request(app)
            .post("/api/v1/intelligence/roadmaps")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ analysisId: analysis._id });
        expect(roadmapRes.status).toBe(400);
    });
});
