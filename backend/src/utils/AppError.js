class AppError extends Error {
    constructor(message, statusCode = 500, code = "INTERNAL_ERROR", details = undefined) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        this.isOperational = true;

        Error.captureStackTrace(this, this.constructor);
    }

    static badRequest(message = "Bad request", details = undefined, code = "BAD_REQUEST") {
        return new AppError(message, 400, code, details);
    }

    static unauthorized(message = "Authentication required", code = "UNAUTHORIZED") {
        return new AppError(message, 401, code);
    }

    static forbidden(message = "You do not have permission to perform this action", code = "FORBIDDEN") {
        return new AppError(message, 403, code);
    }

    static notFound(message = "Resource not found", code = "NOT_FOUND") {
        return new AppError(message, 404, code);
    }

    static conflict(message = "Resource already exists", code = "CONFLICT", details = undefined) {
        return new AppError(message, 409, code, details);
    }

    static gone(message = "Resource is no longer available", code = "GONE") {
        return new AppError(message, 410, code);
    }

    static tooManyRequests(message = "Too many requests", code = "TOO_MANY_REQUESTS") {
        return new AppError(message, 429, code);
    }

    static serviceUnavailable(message = "Service temporarily unavailable", code = "SERVICE_UNAVAILABLE") {
        return new AppError(message, 503, code);
    }
}

module.exports = AppError;
