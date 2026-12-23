const LOG_LEVELS = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40
};

const REDACTED_KEYS = new Set([
    "password",
    "passwordhash",
    "token",
    "accesstoken",
    "refreshtoken",
    "idtoken",
    "authorization",
    "cookie",
    "set-cookie",
    "jwt",
    "jwt_secret",
    "jwtsecret",
    "jwt_refresh_secret",
    "jwtrefreshsecret",
    "secret",
    "apikey",
    "api_key",
    "llm_api_key",
    "llmapikey",
    "ml_service_api_key",
    "mlserviceapikey",
    "internal_api_key",
    "internalapikey",
    "x-internal-api-key",
    "youtube_api_key",
    "youtubeapikey",
    "razorpay_key_secret",
    "razorpaykeysecret",
    "razorpay_webhook_secret",
    "razorpaywebhooksecret",
    "razorpay_signature",
    "x-razorpay-signature",
    "mongodb_uri",
    "mongodburi"
]);

const SENSITIVE_KEY_PATTERN = /(password|secret|apikey|api_key|authorization|set-cookie|mongodb_?uri)/i;

function isSensitiveKey(key) {
    const normalized = String(key).toLowerCase();
    return REDACTED_KEYS.has(normalized) || SENSITIVE_KEY_PATTERN.test(normalized);
}

function redact(value, depth = 0, seen = new WeakSet()) {
    if (value === null || value === undefined || typeof value !== "object" || depth > 4) {
        return value;
    }

    if (seen.has(value)) {
        return "[CIRCULAR]";
    }
    seen.add(value);

    if (Array.isArray(value)) {
        return value.map((item) => redact(item, depth + 1, seen));
    }

    const output = {};
    for (const [key, val] of Object.entries(value)) {
        if (isSensitiveKey(key)) {
            output[key] = "[REDACTED]";
        } else {
            output[key] = redact(val, depth + 1, seen);
        }
    }
    return output;
}

function shouldLog(level) {
    const configured = (process.env.LOG_LEVEL || "info").toLowerCase();
    const threshold = LOG_LEVELS[configured] ?? LOG_LEVELS.info;
    return (LOG_LEVELS[level] ?? LOG_LEVELS.info) >= threshold;
}

function writeLog(level, message, meta) {
    if (!shouldLog(level)) return;

    const entry = {
        timestamp: new Date().toISOString(),
        level,
        message,
        ...(meta ? { meta: redact(meta) } : {})
    };

    const output = JSON.stringify(entry);
    if (level === "error") {
        console.error(output);
    } else if (level === "warn") {
        console.warn(output);
    } else {
        console.log(output);
    }
}

const logger = {
    debug: (message, meta) => writeLog("debug", message, meta),
    info: (message, meta) => writeLog("info", message, meta),
    warn: (message, meta) => writeLog("warn", message, meta),
    error: (message, meta) => writeLog("error", message, meta)
};

module.exports = logger;
