const path = require("path");
const dotenv = require("dotenv");

// Always resolve backend/.env relative to this file so env loading works
// regardless of the terminal's current working directory.
dotenv.config({
    path: path.resolve(__dirname, "../.env"),
    quiet: true
});

const app = require("./app");
const { getEnv } = require("./config/env");
const { connectDB, disconnectDB } = require("./config/db");
const mlClient = require("./services/mlClient.service");
const llmProvider = require("./services/llmProvider.service");
const logger = require("./config/logger");

let server = null;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info("Shutting down TalentIQ server", { signal });

    const forceTimer = setTimeout(() => {
        logger.error("Forced shutdown after timeout");
        process.exit(1);
    }, 10000);
    forceTimer.unref();

    try {
        if (server) {
            await new Promise((resolve, reject) => {
                server.close((err) => (err ? reject(err) : resolve()));
            });
        }
        await disconnectDB();
        process.exit(exitCode);
    } catch (err) {
        logger.error("Error during graceful shutdown", { error: err.message });
        process.exit(1);
    }
}

async function startServer() {
    const env = getEnv();

    if (env.NODE_ENV !== "production" && env.JWT_SECRET.length < 32) {
        logger.warn("JWT_SECRET is shorter than 32 characters; use a stronger secret before production");
    }

    await connectDB(env.MONGODB_URI);

    server = app.listen(env.PORT, () => {
        logger.info("TalentIQ server running", {
            port: env.PORT,
            env: env.NODE_ENV,
            clientUrl: env.CLIENT_URL,
            mlServiceConfigured: mlClient.isConfigured(),
            mlServiceApiKeySet: Boolean(env.ML_SERVICE_API_KEY),
            aiAssistantConfigured: llmProvider.isConfigured(),
            aiProvider: env.LLM_PROVIDER || null,
            aiModel: env.LLM_MODEL || null
        });
    });

    process.on("SIGTERM", () => shutdown("SIGTERM", 0));
    process.on("SIGINT", () => shutdown("SIGINT", 0));
}

process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", {
        reason: reason instanceof Error ? reason.message : String(reason)
    });
    shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
    logger.error("Uncaught exception", { message: err.message, stack: err.stack });
    shutdown("uncaughtException", 1);
});

startServer().catch((err) => {
    logger.error("Failed to start TalentIQ server", { error: err.message });
    process.exit(1);
});