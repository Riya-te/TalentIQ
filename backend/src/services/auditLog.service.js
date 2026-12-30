const { AuditLog } = require("../models/AuditLog");
const logger = require("../config/logger");

const SENSITIVE_META_KEY = /(password|secret|token|cookie|apikey|api_key|signature|mongodb_?uri|authorization)/i;

function maskEmail(rawEmail) {
    const str = String(rawEmail || "").trim().toLowerCase();
    const at = str.indexOf("@");
    if (at <= 0) return "";
    const local = str.slice(0, at);
    const domain = str.slice(at + 1);
    return `${local.slice(0, 1)}***@${domain}`;
}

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
 * Records an immutable, append-only administrative/security audit event without ever
 * failing the primary user request or leaking sensitive credentials into the audit trail.
 */
async function recordAuditLog({
    actor = null,
    actorRole = null,
    action,
    category = "system",
    targetType = "",
    targetId = "",
    organizationId = null,
    requestId = "",
    severity = "info",
    result = "success",
    reason = "",
    summary,
    metadata = {}
}) {
    if (!action || !summary) return null;

    // Avoid 10s Mongoose buffering stalls when real model is used without an active DB connection.
    const isRealMongooseModel =
        AuditLog &&
        AuditLog.modelName === "AuditLog" &&
        typeof AuditLog.db?.readyState === "number";
    if (isRealMongooseModel && AuditLog.db.readyState !== 1) {
        return null;
    }

    const resolvedRole = actor?.role || actorRole || "anonymous";
    const resolvedActorId = actor?._id || null;

    try {
        return await AuditLog.create({
            actorId: resolvedActorId,
            actorRole: resolvedRole,
            action: String(action).slice(0, 120),
            category,
            targetType: String(targetType || "").slice(0, 80),
            targetId: targetId ? String(targetId).slice(0, 120) : "",
            organizationId: organizationId || null,
            requestId: String(requestId || "").slice(0, 120),
            severity: ["info", "warning", "critical"].includes(severity) ? severity : "info",
            result: result === "failure" ? "failure" : "success",
            reason: String(reason || "").slice(0, 300),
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
    sanitizeMetadata,
    maskEmail
};
