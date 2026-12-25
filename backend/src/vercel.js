const app = require("./app");
const { getEnv } = require("./config/env");
const { ensureDBConnected } = require("./config/db");
const logger = require("./config/logger");

let envValidated = false;

function ensureEnvValidated() {
    if (envValidated) return getEnv();
    const env = getEnv();
    envValidated = true;
    return env;
}

function isHealthPath(url = "") {
    const pathname = String(url).split("?")[0].replace(/\/+$/, "");
    return pathname === "/api/health" || pathname === "/api/health/ready";
}

/**
 * Vercel Serverless / Fluid Compute entrypoint for the Express 5 backend.
 * Does NOT call app.listen(), register OS shutdown handlers, or call process.exit().
 * Reuses cached MongoDB Atlas connections across warm invocations.
 */
async function handler(req, res) {
    try {
        const env = ensureEnvValidated();

        // Always allow lightweight liveness/readiness probes to run their own status response
        // without turning a transient DB error into a generic 500.
        if (isHealthPath(req.url)) {
            if (req.url && req.url.split("?")[0].replace(/\/+$/, "") === "/api/health/ready") {
                try {
                    await ensureDBConnected(env.MONGODB_URI);
                } catch (err) {
                    logger.warn("Readiness probe could not establish MongoDB connection", {
                        error: err.message
                    });
                }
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
