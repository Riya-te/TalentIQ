const path = require("path");
const multer = require("multer");
const AppError = require("../utils/AppError");
const { ALLOWED_RESUME_MIME_TYPES } = require("../models/Resume");

function getMaxUploadBytes() {
    const mb = Number(process.env.MAX_UPLOAD_MB) || 5;
    return Math.min(Math.max(mb, 1), 25) * 1024 * 1024;
}

function resumeFileFilter(_req, file, cb) {
    const ext = path.extname(String(file.originalname || "")).toLowerCase();
    const isAllowedExt = ext === ".pdf" || ext === ".docx";
    const isAllowedMime = ALLOWED_RESUME_MIME_TYPES.includes(file.mimetype);

    if (!isAllowedExt || !isAllowedMime) {
        return cb(
            AppError.badRequest("Only PDF and DOCX resume files are allowed", undefined, "INVALID_FILE_TYPE")
        );
    }

    return cb(null, true);
}

function createResumeUploadMiddleware() {
    return multer({
        storage: multer.memoryStorage(),
        limits: {
            fileSize: getMaxUploadBytes(),
            files: 1
        },
        fileFilter: resumeFileFilter
    }).single("resume");
}

function uploadSingleResume(req, res, next) {
    const handler = createResumeUploadMiddleware();
    handler(req, res, (err) => {
        if (!err) return next();

        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
            return next(
                AppError.badRequest(
                    `Resume file exceeds maximum allowed size of ${Number(process.env.MAX_UPLOAD_MB) || 5} MB`,
                    undefined,
                    "FILE_TOO_LARGE"
                )
            );
        }
        return next(err);
    });
}

module.exports = {
    uploadSingleResume,
    getMaxUploadBytes
};
