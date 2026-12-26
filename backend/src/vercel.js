const app = require("./app");
const { getEnv, getEnvValidationIssues } = require("./config/env");
const { ensureDBConnected } = require("./config/db");
const logger = require("./config/logger");

function normalizePathname(url = "") {
    return String(url).split("?")[0].replace(/\/+$/, "");
}

function isLivenessPath(url = "") {
    return normalizePathname(url) === "/api/health";
}

function isReadinessPath(url = "") {
    return normalizePathname(url) === "/api/health/ready";
}

/**
 * Vercel Serverless / Fluid Compute entrypoint for the Express 5 backend.
 * Does NOT call app.listen(), register OS shutdown handlers, or call process.exit().
 * - /api/health always responds as a true liveness probe (never blocked by optional env errors).
 * - /api/health/ready reports 503 with safe env-var names only if configuration is invalid.
 * - Reuses cached MongoDB Atlas connections across warm invocations.
 */
async function handler(req, res) {
    // True liveness check: never fail /api/health on DB outages or optional env validation
    if (isLivenessPath(req.url)) {
        return app(req, res);
    }

    const envIssues = getEnvValidationIssues();
    if (envIssues.length > 0) {
        const issueFields = envIssues.map((issue) => issue.field);
        logger.error("Serverless environment validation failed", {
            invalidFields: issueFields
        });

        if (!res.headersSent) {
            res.statusCode = 503;
            res.setHeader("Content-Type", "application/json");
            if (isReadinessPath(req.url)) {
                res.end(
                    JSON.stringify({
                        success: false,
                        message: "TalentIQ API is not ready",
                        data: {
                            status: "degraded",
                            configIssues: issueFields,
                            timestamp: new Date().toISOString()
                        }
                    })
                );
            } else {
                res.end(
                    JSON.stringify({
                        success: false,
                        error: {
                            code: "SERVER_CONFIG_ERROR",
                            message: "Server environment configuration is incomplete or invalid."
                        }
                    })
                );
            }
        }
        return;
    }

    try {
        const env = getEnv();

        // Allow readiness probe to report structured dependency statuses even when DB is down
        if (isReadinessPath(req.url)) {
            try {
                await ensureDBConnected(env.MONGODB_URI);
            } catch (err) {
                logger.warn("Readiness probe could not establish MongoDB connection", {
                    error: err && err.message ? err.message : "connection_failed"
                });
            }
            return app(req, res);
        }

        await ensureDBConnected(env.MONGODB_URI);
        return app(req, res);
    } catch (err) {
        logger.error("Serverless handler initialization failed", {
            error: err && err.message ? err.message : "Unknown initialization error"
        });
        if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(
                JSON.stringify({
                    success: false,
                    error: {
                        code: "SERVER_INIT_ERROR",
                        message: "Service initialization failed"
                    }
                })
            );
        }
    }
}

module.exports = handler;
module.exports.default = handler;
module.exports.app = app;
