const { rateLimit } = require("express-rate-limit");
const { sendError } = require("../utils/apiResponse");

function createLimiter({ windowMs, limit, message, code = "RATE_LIMIT_EXCEEDED" }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: (req, res) => {
            sendError(res, {
                statusCode: 429,
                code,
                message,
                requestId: req.id
            });
        }
    });
}

function createApiLimiter() {
    const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
    const limit = Number(process.env.RATE_LIMIT_MAX) || 200;

    return createLimiter({
        windowMs,
        limit,
        message: "Too many requests. Please try again later."
    });
}

function createAuthLimiter() {
    return createLimiter({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        code: "AUTH_RATE_LIMIT_EXCEEDED",
        message: "Too many authentication attempts. Please try again later."
    });
}

module.exports = {
    createLimiter,
    createApiLimiter,
    createAuthLimiter
};
