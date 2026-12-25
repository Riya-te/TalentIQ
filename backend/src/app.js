const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const requestId = require("./middleware/requestId");
const parseCookies = require("./middleware/cookies");
const { createApiLimiter } = require("./middleware/rateLimiter");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const paymentController = require("./controllers/payment.controller");
const healthRoutes = require("./routes/health.routes");
const apiV1Routes = require("./routes/index");

const app = express();

app.disable("x-powered-by");

// Safe reverse-proxy configuration for cloud hosts (Render/Railway/Fly/ALB).
// Prefer an exact hop count (e.g. TRUST_PROXY=1) so clients cannot spoof X-Forwarded-For.
function parseTrustProxy(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return false;
    const val = String(raw).trim().toLowerCase();
    if (val === "false" || val === "0") return false;
    if (val === "true") return true;
    if (/^\d+$/.test(val)) return Number(val);
    return false;
}
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY));

// Request correlation & security headers
app.use(requestId);
app.use(helmet());
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173",
        credentials: true
    })
);

// Rate limiting on API routes (skip lightweight liveness/readiness probes, with or without trailing slash)
const apiLimiter = createApiLimiter();
app.use("/api", (req, res, next) => {
    const normalizedPath = req.path.replace(/\/+$/, "");
    if (normalizedPath === "/health" || normalizedPath === "/health/ready") {
        return next();
    }
    return apiLimiter(req, res, next);
});

// Razorpay webhook MUST receive raw unmodified request bytes before express.json()
app.post(
    "/api/v1/payments/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    paymentController.handleWebhook
);

// Body & cookie parsing with conservative size limits (file uploads use Multer separately)
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(parseCookies);

// Routes
app.use("/api/health", healthRoutes);
app.use("/api/v1", apiV1Routes);

// 404 & centralized error handling (must stay last)
app.use(notFound);
app.use(errorHandler);

module.exports = app;