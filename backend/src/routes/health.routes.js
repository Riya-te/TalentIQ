const express = require("express");
const { getDBStatus } = require("../config/db");
const mlClient = require("../services/mlClient.service");
const llmProvider = require("../services/llmProvider.service");
const { isRazorpayConfigured, isTestModeConfigured } = require("../config/razorpay");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

// Liveness check — confirms the HTTP server is responsive (preserves original contract)
router.get("/", (_req, res) => {
    return sendSuccess(res, {
        statusCode: 200,
        message: "TalentIQ API is running",
        data: {
            status: "ok",
            uptimeSeconds: Math.floor(process.uptime()),
            timestamp: new Date().toISOString()
        }
    });
});

// Readiness check — verifies required dependencies (MongoDB Atlas) and reports ML/AI status
router.get("/ready", (_req, res) => {
    const db = getDBStatus();
    const mlConfigured = mlClient.isConfigured();
    const mlCircuit = mlClient.getCircuitState();
    const llmConfig = llmProvider.getLlmConfig();
    const aiConfigured = llmProvider.isConfigured();
    const ready = db.ready;

    return res.status(ready ? 200 : 503).json({
        success: ready,
        message: ready ? "TalentIQ API is ready" : "TalentIQ API is not ready",
        data: {
            status: ready ? "ready" : "degraded",
            dependencies: {
                database: db,
                mlService: {
                    configured: mlConfigured,
                    status: mlConfigured ? mlCircuit.state : "not_configured",
                    circuitBreaker: mlCircuit
                },
                aiAssistant: {
                    configured: aiConfigured,
                    status: aiConfigured ? "configured" : "not_configured",
                    provider: llmConfig.provider || null,
                    model: llmConfig.model || null,
                    missing: aiConfigured
                        ? []
                        : typeof llmProvider.getMissingConfigKeys === "function"
                            ? llmProvider.getMissingConfigKeys()
                            : []
                },
                payments: {
                    configured: isRazorpayConfigured(),
                    testMode: isTestModeConfigured()
                }
            },
            timestamp: new Date().toISOString()
        }
    });
});

module.exports = router;
