const crypto = require("crypto");

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

function requestId(req, res, next) {
    const incoming = req.headers["x-request-id"];
    const id = typeof incoming === "string" && SAFE_REQUEST_ID.test(incoming)
        ? incoming
        : crypto.randomUUID();

    req.id = id;
    res.setHeader("X-Request-Id", id);
    next();
}

module.exports = requestId;
