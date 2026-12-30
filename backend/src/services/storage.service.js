const crypto = require("crypto");
const path = require("path");
const LocalStorageProvider = require("../storage/LocalStorageProvider");
const VercelBlobStorageProvider = require("../storage/VercelBlobStorageProvider");
const { Resume, ALLOWED_RESUME_MIME_TYPES } = require("../models/Resume");
const { Application } = require("../models/Application");
const { CandidateProfile } = require("../models/CandidateProfile");
const { calculateProfileCompletion } = require("../models/CandidateProfile");
const AppError = require("../utils/AppError");
const { requireOrganizationId } = require("../utils/tenant");
const { trackUsageEvent } = require("./usageTracking.service");

function mimeCategoryFromMime(mimeType) {
    if (String(mimeType || "").includes("pdf")) return "pdf";
    if (String(mimeType || "").includes("wordprocessingml")) return "docx";
    return "other";
}

const PDF_MAGIC = Buffer.from("%PDF-");
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const providersByName = new Map();

function getStorageProvider(requestedProvider) {
    const providerName = String(requestedProvider || process.env.STORAGE_PROVIDER || "local").toLowerCase();

    if (providersByName.has(providerName)) {
        return providersByName.get(providerName);
    }

    if (providerName === "local") {
        const provider = new LocalStorageProvider(process.env.UPLOAD_DIR || "uploads");
        providersByName.set(providerName, provider);
        return provider;
    }

    if (providerName === "vercel_blob") {
        const provider = new VercelBlobStorageProvider();
        providersByName.set(providerName, provider);
        return provider;
    }

    // Future AWS S3 integration drops in here without touching controllers or business logic
    throw AppError.serviceUnavailable(`Storage provider "${providerName}" is not configured yet`);
}

function resetStorageProvider() {
    providersByName.clear();
}

function sanitizeOriginalFilename(rawName) {
    const base = path.basename(String(rawName || "resume")).replace(/[\r\n\0"\\/:*?<>|]+/g, "_").trim();
    const cleaned = base || "resume";
    return cleaned.length > 200 ? cleaned.slice(-200) : cleaned;
}

function isLikelyPdf(buffer) {
    return buffer.length >= PDF_MAGIC.length && buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
}

function isLikelyDocx(buffer) {
    if (buffer.length < 4 || !buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
        return false;
    }
    const content = buffer.toString("latin1");
    return content.includes("[Content_Types].xml") && content.includes("word/");
}

/**
 * Validates file extension, declared MIME type, and actual binary signature.
 * Returns canonical metadata so callers never trust client-supplied MIME types.
 */
function detectAndValidateResumeFile(file) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        throw AppError.badRequest("Resume file is required", undefined, "RESUME_REQUIRED");
    }

    const originalFilename = sanitizeOriginalFilename(file.originalname);
    const ext = path.extname(originalFilename).toLowerCase();

    if (ext !== ".pdf" && ext !== ".docx") {
        throw AppError.badRequest("Only PDF and DOCX resume files are allowed", undefined, "INVALID_FILE_TYPE");
    }

    if (!ALLOWED_RESUME_MIME_TYPES.includes(file.mimetype)) {
        throw AppError.badRequest("Unsupported resume MIME type", undefined, "INVALID_FILE_TYPE");
    }

    if (ext === ".pdf") {
        if (file.mimetype !== "application/pdf" || !isLikelyPdf(file.buffer)) {
            throw AppError.badRequest(
                "Invalid PDF file content signature",
                undefined,
                "INVALID_FILE_SIGNATURE"
            );
        }
        return {
            extension: "pdf",
            mimeType: "application/pdf",
            originalFilename
        };
    }

    const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (file.mimetype !== docxMime || !isLikelyDocx(file.buffer)) {
        throw AppError.badRequest(
            "Invalid DOCX file content signature",
            undefined,
            "INVALID_FILE_SIGNATURE"
        );
    }

    return {
        extension: "docx",
        mimeType: docxMime,
        originalFilename
    };
}

function buildContentDisposition(filename) {
    const safeAscii = sanitizeOriginalFilename(filename).replace(/[^\x20-\x7E]/g, "_");
    return `attachment; filename="${safeAscii}"`;
}

async function canAccessResume(actor, resume) {
    if (!actor || !resume) return false;

    if (actor.role === "candidate") {
        return String(resume.userId) === String(actor._id);
    }

    if (actor.role === "admin" || actor.role === "recruiter") {
        const organizationId = requireOrganizationId(actor);
        const authorizedApp = await Application.findOne({
            organizationId,
            resumeId: resume._id,
            candidateId: resume.userId
        }).select("_id");
        return Boolean(authorizedApp);
    }

    return false;
}

async function syncProfileResume(userId, resumeId) {
    const existing = await CandidateProfile.findOne({ userId });
    if (!existing) return;

    existing.resumeId = resumeId;
    existing.profileCompletionPercentage = calculateProfileCompletion(existing);
    await existing.save();
}

async function uploadResume(actor, file) {
    const validated = detectAndValidateResumeFile(file);
    const provider = getStorageProvider();
    const checksumSha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");

    const startedAt = Date.now();
    let saved;
    try {
        saved = await provider.save(file.buffer, {
            extension: validated.extension,
            folder: "resumes",
            contentType: validated.mimeType
        });
    } catch (saveErr) {
        void trackUsageEvent({
            service: "storage",
            provider: provider.name || "unknown",
            feature: "resume_storage",
            operation: "file_upload",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null,
            units: 1,
            unitType: "file_upload",
            bytes: file.buffer.length,
            durationMs: Math.max(0, Date.now() - startedAt),
            status: "error",
            errorCode: saveErr?.code || "STORAGE_ERROR",
            metadata: { mimeCategory: validated.extension, fileCountDelta: 0 }
        });
        throw saveErr;
    }

    let resume;
    try {
        // Demote previous current resume records; keep referenced files intact for application history
        await Resume.updateMany(
            { userId: actor._id, isCurrent: true },
            { $set: { isCurrent: false } }
        );

        resume = await Resume.create({
            userId: actor._id,
            storageProvider: saved.storageProvider,
            storageKey: saved.storageKey,
            originalFilename: validated.originalFilename,
            mimeType: validated.mimeType,
            fileSize: file.buffer.length,
            checksumSha256,
            isCurrent: true,
            uploadedAt: new Date()
        });

        await syncProfileResume(actor._id, resume._id);

        void trackUsageEvent({
            service: "storage",
            provider: saved.storageProvider || provider.name || "unknown",
            feature: "resume_storage",
            operation: "file_upload",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null,
            units: 1,
            unitType: "file_upload",
            bytes: file.buffer.length,
            durationMs: Math.max(0, Date.now() - startedAt),
            status: "success",
            metadata: { mimeCategory: validated.extension, fileCountDelta: 1 }
        });
    } catch (err) {
        await provider.delete(saved.storageKey).catch(() => {});
        throw err;
    }

    return resume;
}

async function getMyCurrentResume(actor) {
    const resume = await Resume.findOne({ userId: actor._id, isCurrent: true }).sort({ uploadedAt: -1 });
    if (!resume) {
        throw AppError.notFound("No resume uploaded yet", "RESUME_NOT_FOUND");
    }
    return resume;
}

async function getResumeMetadata(actor, resumeId) {
    const resume = await Resume.findById(resumeId);
    if (!resume) {
        throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    const allowed = await canAccessResume(actor, resume);
    if (!allowed) {
        throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    return resume;
}

async function getResumeDownload(actor, resumeId) {
    const resume = await Resume.findById(resumeId).select("+storageKey");
    if (!resume) {
        throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    const allowed = await canAccessResume(actor, resume);
    if (!allowed) {
        throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    const provider = getStorageProvider(resume.storageProvider);
    const startedAt = Date.now();
    const stream = await provider.getStream(resume.storageKey);

    void trackUsageEvent({
        service: "storage",
        provider: resume.storageProvider || provider.name || "unknown",
        feature: "resume_storage",
        operation: "file_download",
        userId: actor?._id || null,
        organizationId: actor?.organizationId || null,
        units: 1,
        unitType: "file_download",
        bytes: typeof resume.fileSize === "number" ? resume.fileSize : null,
        durationMs: Math.max(0, Date.now() - startedAt),
        status: "success",
        metadata: { mimeCategory: mimeCategoryFromMime(resume.mimeType), fileCountDelta: 0 }
    });

    return {
        stream,
        mimeType: resume.mimeType,
        fileSize: resume.fileSize,
        contentDisposition: buildContentDisposition(resume.originalFilename)
    };
}

async function deleteResume(actor, resumeId) {
    const resume = await Resume.findById(resumeId).select("+storageKey");
    if (!resume || String(resume.userId) !== String(actor._id)) {
        throw AppError.notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    const referencingApp = await Application.findOne({ resumeId: resume._id }).select("_id");
    if (referencingApp) {
        throw AppError.conflict(
            "Cannot delete a resume that is referenced by an existing job application. Upload a new resume instead.",
            "RESUME_IN_USE"
        );
    }

    const provider = getStorageProvider(resume.storageProvider);
    const startedAt = Date.now();
    try {
        await provider.delete(resume.storageKey);
    } catch (delErr) {
        void trackUsageEvent({
            service: "storage",
            provider: resume.storageProvider || provider.name || "unknown",
            feature: "resume_storage",
            operation: "file_delete",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null,
            units: 1,
            unitType: "file_delete",
            bytes: typeof resume.fileSize === "number" ? resume.fileSize : null,
            durationMs: Math.max(0, Date.now() - startedAt),
            status: "error",
            errorCode: delErr?.code || "STORAGE_ERROR",
            metadata: { mimeCategory: mimeCategoryFromMime(resume.mimeType), fileCountDelta: 0 }
        });
        throw delErr;
    }
    await Resume.deleteOne({ _id: resume._id });

    void trackUsageEvent({
        service: "storage",
        provider: resume.storageProvider || provider.name || "unknown",
        feature: "resume_storage",
        operation: "file_delete",
        userId: actor?._id || null,
        organizationId: actor?.organizationId || null,
        units: 1,
        unitType: "file_delete",
        bytes: typeof resume.fileSize === "number" ? resume.fileSize : null,
        durationMs: Math.max(0, Date.now() - startedAt),
        status: "success",
        metadata: { mimeCategory: mimeCategoryFromMime(resume.mimeType), fileCountDelta: -1 }
    });

    if (resume.isCurrent) {
        const latest = await Resume.findOne({ userId: actor._id }).sort({ uploadedAt: -1 });
        if (latest) {
            latest.isCurrent = true;
            await latest.save();
            await syncProfileResume(actor._id, latest._id);
        } else {
            await syncProfileResume(actor._id, null);
        }
    }

    return { deleted: true, id: resume._id };
}

module.exports = {
    getStorageProvider,
    resetStorageProvider,
    sanitizeOriginalFilename,
    detectAndValidateResumeFile,
    buildContentDisposition,
    uploadResume,
    getMyCurrentResume,
    getResumeMetadata,
    getResumeDownload,
    deleteResume,
    canAccessResume
};
