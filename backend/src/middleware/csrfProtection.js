const AppError = require("../utils/AppError");

function getAllowedOrigins() {
    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    try {
        return new Set([new URL(clientUrl).origin]);
    } catch {
        return new Set([clientUrl]);
    }
}

function extractOrigin(headerValue) {
    try {
        return new URL(headerValue).origin;
    } catch {
        return null;
    }
}

/**
 * Protects cookie-based state-changing auth endpoints (refresh/logout) against CSRF.
 * - Rejects any request carrying an Origin or Referer from an untrusted origin.
 * - In production, requires either a trusted Origin/Referer or an explicit X-Requested-With header.
 */
function csrfProtection(req, _res, next) {
    const allowedOrigins = getAllowedOrigins();
    const originHeader = req.headers.origin;
    const refererHeader = req.headers.referer;
    const customHeader = req.headers["x-requested-with"];

    if (originHeader) {
        const origin = extractOrigin(originHeader);
        if (!origin || !allowedOrigins.has(origin)) {
            return next(AppError.forbidden("Cross-site request rejected", "CSRF_REJECTED"));
        }
        return next();
    }

    if (refererHeader) {
        const refererOrigin = extractOrigin(refererHeader);
        if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
            return next(AppError.forbidden("Cross-site request rejected", "CSRF_REJECTED"));
        }
        return next();
    }

    if (process.env.NODE_ENV === "production" && !customHeader) {
        return next(AppError.forbidden("Missing origin or CSRF header", "CSRF_REJECTED"));
    }

    return next();
}

module.exports = csrfProtection;
