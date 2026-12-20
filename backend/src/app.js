const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const requestId = require("./middleware/requestId");
const parseCookies = require("./middleware/cookies");
const { createApiLimiter } = require("./middleware/rateLimiter");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const healthRoutes = require("./routes/health.routes");
const apiV1Routes = require("./routes/index");

const app = express();

app.disable("x-powered-by");

// Request correlation & security headers
app.use(requestId);
app.use(helmet());
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173",
        credentials: true
    })
);

// Body & cookie parsing with conservative size limits (file uploads use Multer separately)
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(parseCookies);

// Rate limiting on API routes (skip lightweight liveness/readiness probes, with or without trailing slash)
const apiLimiter = createApiLimiter();
app.use("/api", (req, res, next) => {
    const normalizedPath = req.path.replace(/\/+$/, "");
    if (normalizedPath === "/health" || normalizedPath === "/health/ready") {
        return next();
    }
    return apiLimiter(req, res, next);
});

// Routes
app.use("/api/health", healthRoutes);
app.use("/api/v1", apiV1Routes);

// 404 & centralized error handling (must stay last)
app.use(notFound);
app.use(errorHandler);

module.exports = app;