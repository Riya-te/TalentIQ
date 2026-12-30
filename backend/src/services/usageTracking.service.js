const { UsageEvent } = require("../models/UsageEvent");
const logger = require("../config/logger");

const SENSITIVE_META_KEY =
    /(password|secret|access_?token|refresh_?token|auth_?token|id_?token|csrf_?token|blob_?.*token|cookie|api_?key|signature|authorization|email|phone|resume|filename|prompt|message|reply|content|text|body|payload|mongodb_?uri|storage_?key)/i;

function getUtcDateKeys(date = new Date()) {
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const iso = d.toISOString();
    return {
        eventDate: iso.slice(0, 10), // YYYY-MM-DD
        periodMonth: iso.slice(0, 7) // YYYY-MM
    };
}

function toSafeNonNegativeNumber(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return null;
    }
    return value;
}

function toSafeString(value, maxLen = 80) {
    if (value == null) return "";
    return String(value).trim().slice(0, maxLen);
}

/**
 * Strips sensitive keys, PII, prompts, resume contents, and non-scalar objects
 * before storing optional telemetry metadata.
 */
function sanitizeUsageMetadata(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return {};
    }
    const clean = {};
    let count = 0;
    for (const [key, value] of Object.entries(input)) {
        if (count >= 16) break;
        if (SENSITIVE_META_KEY.test(key)) continue;
        if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
            if (typeof value === "number" && !Number.isFinite(value)) continue;
            clean[key] = typeof value === "string" ? value.slice(0, 120) : value;
            count += 1;
        }
    }
    return clean;
}

/**
 * Extracts exact token counts returned by the Gemini Developer API `usageMetadata`.
 * Never invents or estimates missing token counts (returns null when unavailable).
 */
function extractGeminiUsageMetadata(responseData) {
    const meta = responseData && responseData.usageMetadata;
    if (!meta || typeof meta !== "object") {
        return {
            inputTokens: null,
            outputTokens: null,
            totalTokens: null,
            thoughtsTokens: null
        };
    }

    const inputTokens = toSafeNonNegativeNumber(meta.promptTokenCount);
    const outputTokens = toSafeNonNegativeNumber(meta.candidatesTokenCount);
    const thoughtsTokens = toSafeNonNegativeNumber(meta.thoughtsTokenCount);
    const totalTokens = toSafeNonNegativeNumber(meta.totalTokenCount);

    return {
        inputTokens,
        outputTokens,
        totalTokens,
        thoughtsTokens
    };
}

/**
 * Persists a single sanitized UsageEvent asynchronously without ever throwing
 * or disrupting user-facing API requests. Duplicate `idempotencyKey` entries
 * (MongoDB error 11000) are safely ignored to prevent retry double-counting.
 */
async function persistUsageEvent(payload = {}) {
    try {
        const service = toSafeString(payload.service, 40);
        const operation = toSafeString(payload.operation, 80);
        if (!service || !operation) return null;

        // Avoid 10s Mongoose buffering stalls when using the real model without an active DB connection.
        // Mocked UsageEvent models in unit tests do not define modelName/db.readyState and continue normally.
        const isRealMongooseModel =
            UsageEvent &&
            UsageEvent.modelName === "UsageEvent" &&
            typeof UsageEvent.db?.readyState === "number";
        if (isRealMongooseModel && UsageEvent.db.readyState !== 1) {
            return null;
        }

        const now = payload.timestamp instanceof Date ? payload.timestamp : new Date();
        const { eventDate, periodMonth } = getUtcDateKeys(now);

        const doc = {
            service,
            provider: toSafeString(payload.provider, 60),
            model: toSafeString(payload.model, 100),
            feature: toSafeString(payload.feature || "general", 80) || "general",
            operation,
            userId: payload.userId || null,
            organizationId: payload.organizationId || null,
            units: toSafeNonNegativeNumber(payload.units) ?? 1,
            unitType: toSafeString(payload.unitType || "request", 40) || "request",
            inputTokens: toSafeNonNegativeNumber(payload.inputTokens),
            outputTokens: toSafeNonNegativeNumber(payload.outputTokens),
            totalTokens: toSafeNonNegativeNumber(payload.totalTokens),
            durationMs: toSafeNonNegativeNumber(payload.durationMs),
            bytes: toSafeNonNegativeNumber(payload.bytes),
            errorCode: toSafeString(payload.errorCode, 80),
            // Never fabricate API costs from assumed pricing; remain null unless explicitly supplied.
            estimatedCostPaise: toSafeNonNegativeNumber(payload.estimatedCostPaise),
            status: ["success", "error", "fallback"].includes(payload.status) ? payload.status : "success",
            eventDate,
            periodMonth,
            metadata: sanitizeUsageMetadata(payload.metadata)
        };

        const idempotencyKey = toSafeString(payload.idempotencyKey, 160);
        if (idempotencyKey) {
            doc.idempotencyKey = idempotencyKey;
        }

        return await UsageEvent.create(doc);
    } catch (err) {
        // Safely deduplicate retried writes sharing an idempotencyKey
        if (err && err.code === 11000) {
            return null;
        }
        logger.warn("Failed to record UsageEvent (non-blocking)", {
            service: payload?.service,
            operation: payload?.operation,
            error: err && err.message ? err.message.slice(0, 120) : "unknown"
        });
        return null;
    }
}

/**
 * Non-blocking fire-and-forget wrapper.
 * Schedules persistence asynchronously via setImmediate in non-test environments
 * so monitoring never adds latency to Gemini, ML, storage, or DB responses.
 * Always resolves (never rejects).
 */
function trackUsageEvent(payload) {
    if (process.env.NODE_ENV === "test") {
        // Return the promise directly in tests so suites can await deterministically
        return persistUsageEvent(payload);
    }

    setImmediate(() => {
        void persistUsageEvent(payload);
    });
    return Promise.resolve(null);
}

/**
 * Lightweight opt-in tracker for selected expensive application-level MongoDB queries
 * (never attaches global Mongoose hooks).
 */
function trackDatabaseQuery({
    operation,
    feature = "admin_analytics",
    durationMs = null,
    status = "success",
    units = 1,
    errorCode = "",
    userId = null,
    organizationId = null,
    metadata = {}
}) {
    return trackUsageEvent({
        service: "database",
        provider: "mongodb_atlas",
        operation,
        feature,
        userId,
        organizationId,
        units,
        unitType: "query",
        durationMs,
        status,
        errorCode,
        metadata
    });
}

module.exports = {
    trackUsageEvent,
    persistUsageEvent,
    extractGeminiUsageMetadata,
    sanitizeUsageMetadata,
    trackDatabaseQuery,
    getUtcDateKeys
};
