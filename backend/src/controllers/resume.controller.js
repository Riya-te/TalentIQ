const storageService = require("../services/storage.service");
const { sendSuccess, sendCreated } = require("../utils/apiResponse");

async function uploadResume(req, res) {
    const resume = await storageService.uploadResume(req.user, req.file);
    return sendCreated(res, { resume }, "Resume uploaded successfully");
}

async function getMyResume(req, res) {
    const resume = await storageService.getMyCurrentResume(req.user);
    return sendSuccess(res, { statusCode: 200, data: { resume } });
}

async function getResumeMetadata(req, res) {
    const resume = await storageService.getResumeMetadata(req.user, req.params.resumeId);
    return sendSuccess(res, { statusCode: 200, data: { resume } });
}

async function downloadResume(req, res) {
    const { stream, mimeType, fileSize, contentDisposition } =
        await storageService.getResumeDownload(req.user, req.params.resumeId);

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", String(fileSize));
    res.setHeader("Content-Disposition", contentDisposition);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    stream.on("error", () => {
        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                error: { code: "FILE_READ_ERROR", message: "Failed to read resume file" }
            });
        } else {
            res.end();
        }
    });

    stream.pipe(res);
}

async function deleteResume(req, res) {
    const result = await storageService.deleteResume(req.user, req.params.resumeId);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Resume deleted successfully",
        data: result
    });
}

module.exports = {
    uploadResume,
    getMyResume,
    getResumeMetadata,
    downloadResume,
    deleteResume
};
