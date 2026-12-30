const { AuditLog } = require("../models/AuditLog");
const logger = require("../config/logger");

const SENSITIVE_META_KEY = /(password|secret|token|cookie|apikey|api_key|signature|mongodb_?uri)/i;

function sanitizeMetadata(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return {};
    }
    const clean = {};
    for (const [key, value] of Object.entries(input)) {
        if (SENSITIVE_META_KEY.test(key)) continue;
        if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
            clean[key] = typeof value === "string" ? value.slice(0, 200) : value;
        }
    }
    return clean;
}

/**
 * Records an immutable administrative/security audit event without ever failing
 * the primary user request or leaking sensitive credentials into the audit trail.
 */
async function recordAuditLog({
    actor,
    action,
    category = "system",
    targetType = "",
    targetId = "",
    organizationId = null,
    requestId = "",
    severity = "info",
    summary,
    metadata = {}
}) {
    if (!actor || !actor._id || !action || !summary) return null;

    try {
        return await AuditLog.create({
            actorId: actor._id,
            actorRole: actor.role || "admin",
            action: String(action).slice(0, 120),
            category,
            targetType: String(targetType || "").slice(0, 80),
            targetId: targetId ? String(targetId).slice(0, 120) : "",
            organizationId: organizationId || null,
            requestId: String(requestId || "").slice(0, 120),
            severity,
            summary: String(summary).slice(0, 400),
            metadata: sanitizeMetadata(metadata)
        });
    } catch (err) {
        logger.warn("Failed to write audit log", {
            action,
            error: err && err.message ? err.message : "unknown"
        });
        return null;
    }
}

module.exports = {
    recordAuditLog,
    sanitizeMetadata
};
