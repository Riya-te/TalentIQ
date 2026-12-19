const { ZodError } = require("zod");
const mongoose = require("mongoose");
const logger = require("../config/logger");
const AppError = require("../utils/AppError");
const { sendError } = require("../utils/apiResponse");

function normalizeError(err) {
    if (err instanceof AppError) {
        return err;
    }

    if (err instanceof ZodError) {
        const details = err.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message
        }));
        return AppError.badRequest("Validation failed", details, "VALIDATION_ERROR");
    }

    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return AppError.badRequest("Malformed JSON request body", undefined, "INVALID_JSON");
    }

    if (err instanceof mongoose.Error.CastError) {
        return AppError.badRequest(`Invalid value for field "${err.path}"`, undefined, "INVALID_ID");
    }

    if (err instanceof mongoose.Error.ValidationError) {
        const details = Object.values(err.errors).map((e) => ({
            field: e.path,
            message: e.message
        }));
        return AppError.badRequest("Database validation failed", details, "VALIDATION_ERROR");
    }

    if (err && err.code === 11000) {
        const fields = Object.keys(err.keyPattern || err.keyValue || {});
        const label = fields.length > 0 ? fields.join(", ") : "field";
        return AppError.conflict(`A record with this ${label} already exists`, "DUPLICATE_KEY", { fields });
    }

    if (err && err.name === "TokenExpiredError") {
        return AppError.unauthorized("Token has expired", "TOKEN_EXPIRED");
    }

    if (err && err.name === "JsonWebTokenError") {
        return AppError.unauthorized("Invalid authentication token", "INVALID_TOKEN");
    }

    if (err && err.name === "MulterError") {
        return AppError.badRequest(err.message, undefined, "UPLOAD_ERROR");
    }

    return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
    const normalized = normalizeError(err);
    const isProduction = process.env.NODE_ENV === "production";

    if (normalized) {
        if (normalized.statusCode >= 500) {
            logger.error(normalized.message, {
                requestId: req.id,
                method: req.method,
                path: req.originalUrl,
                code: normalized.code,
                stack: isProduction ? undefined : err.stack
            });
        }

        return sendError(res, {
            statusCode: normalized.statusCode,
            code: normalized.code,
            message: normalized.message,
            details: normalized.details,
            requestId: req.id,
            stack: isProduction ? undefined : normalized.stack
        });
    }

    logger.error("Unhandled error", {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        name: err?.name,
        message: err?.message,
        stack: err?.stack
    });

    return sendError(res, {
        statusCode: 500,
        code: "INTERNAL_ERROR",
        message: isProduction ? "An unexpected error occurred" : (err?.message || "Internal server error"),
        requestId: req.id,
        stack: isProduction ? undefined : err?.stack
    });
}

module.exports = errorHandler;
