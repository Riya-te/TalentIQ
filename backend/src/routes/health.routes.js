const express = require("express");
const { getDBStatus } = require("../config/db");
const mlClient = require("../services/mlClient.service");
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
    const aiConfigured = Boolean(process.env.LLM_API_KEY);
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
                    status: aiConfigured ? "pending_integration" : "not_configured"
                }
            },
            timestamp: new Date().toISOString()
        }
    });
});

module.exports = router;
