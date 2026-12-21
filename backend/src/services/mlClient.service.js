const logger = require("../config/logger");

const DEFAULT_PARSE_TIMEOUT_MS = 12000;
const DEFAULT_MATCH_TIMEOUT_MS = 5000;
const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 30 * 1000;

const circuit = {
    state: "closed", // "closed" | "open" | "half_open"
    consecutiveFailures: 0,
    openedAt: null
};

function getConfig() {
    const baseUrl = String(process.env.ML_SERVICE_URL || "").trim().replace(/\/+$/, "");
    const apiKey = String(process.env.ML_SERVICE_API_KEY || "").trim();
    const configuredTimeout = Number(process.env.ML_SERVICE_TIMEOUT_MS);
    const parseTimeoutMs =
        Number.isFinite(configuredTimeout) && configuredTimeout >= 1000
            ? configuredTimeout
            : DEFAULT_PARSE_TIMEOUT_MS;

    return {
        baseUrl,
        apiKey,
        parseTimeoutMs,
        matchTimeoutMs: Math.min(parseTimeoutMs, DEFAULT_MATCH_TIMEOUT_MS)
    };
}

function isConfigured() {
    const { baseUrl } = getConfig();
    return Boolean(baseUrl && /^https?:\/\//i.test(baseUrl));
}

function getCircuitState() {
    return {
        state: circuit.state,
        consecutiveFailures: circuit.consecutiveFailures,
        openedAt: circuit.openedAt ? new Date(circuit.openedAt).toISOString() : null
    };
}

function resetCircuitBreaker() {
    circuit.state = "closed";
    circuit.consecutiveFailures = 0;
    circuit.openedAt = null;
}

function canAttemptRequest() {
    if (circuit.state === "closed") return true;
    if (circuit.state === "open") {
        if (Date.now() - (circuit.openedAt || 0) >= COOLDOWN_MS) {
            circuit.state = "half_open";
            logger.info("ML service circuit breaker transitioning to half_open");
            return true;
        }
        return false;
    }
    return true;
}

function recordSuccess() {
    if (circuit.state !== "closed" || circuit.consecutiveFailures > 0) {
        logger.info("ML service circuit breaker closed after successful response");
    }
    resetCircuitBreaker();
}

function recordFailure(reason) {
    circuit.consecutiveFailures += 1;
    if (circuit.state === "half_open" || circuit.consecutiveFailures >= FAILURE_THRESHOLD) {
        circuit.state = "open";
        circuit.openedAt = Date.now();
        logger.warn("ML service circuit breaker opened", {
            reason,
            consecutiveFailures: circuit.consecutiveFailures,
            cooldownMs: COOLDOWN_MS
        });
    }
}

/**
 * Performs a single internal POST request to the FastAPI ML service.
 * Never retries expensive ML operations automatically, never exposes API keys,
 * and returns a structured result object { ok, status, data, reason }.
 */
async function postInternal(endpoint, body, timeoutMs) {
    const { baseUrl, apiKey } = getConfig();

    if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
        return { ok: false, status: null, data: null, reason: "not_configured" };
    }

    if (!canAttemptRequest()) {
        return { ok: false, status: null, data: null, reason: "circuit_open" };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const headers = {
            "Content-Type": "application/json",
            ...(apiKey ? { "X-Internal-API-Key": apiKey } : {})
        };

        const response = await fetch(`${baseUrl}${endpoint}`, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
            signal: controller.signal
        });

        if (!response.ok) {
            const reason =
                response.status === 401
                    ? "unauthorized"
                    : response.status === 413
                        ? "payload_too_large"
                        : response.status === 503
                            ? "service_unavailable"
                            : `http_${response.status}`;

            if (response.status >= 500) {
                recordFailure(reason);
            }

            logger.warn("Internal ML service returned non-OK status", {
                endpoint,
                status: response.status,
                reason
            });
            return { ok: false, status: response.status, data: null, reason };
        }

        const data = await response.json();
        recordSuccess();
        return { ok: true, status: response.status, data, reason: "ok" };
    } catch (err) {
        const reason = err && err.name === "AbortError" ? "timeout" : "unreachable";
        recordFailure(reason);
        logger.warn("Internal ML service request failed", { endpoint, reason });
        return { ok: false, status: null, data: null, reason };
    } finally {
        clearTimeout(timeout);
    }
}

async function parseResume({ buffer, mimeType, originalFilename = "resume", enableOcr = false }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return { ok: false, status: null, data: null, reason: "empty_buffer" };
    }

    const { parseTimeoutMs } = getConfig();
    return postInternal(
        "/internal/v1/resumes/parse",
        {
            filename: originalFilename,
            mime_type: mimeType,
            content_base64: buffer.toString("base64"),
            enable_ocr: Boolean(enableOcr)
        },
        parseTimeoutMs
    );
}

async function matchResumeToJob({
    resumeText,
    jobText,
    requiredSkills = [],
    preferredSkills = []
}) {
    const { matchTimeoutMs } = getConfig();
    return postInternal(
        "/internal/v1/match",
        {
            resume_text: String(resumeText || ""),
            job_text: String(jobText || ""),
            required_skills: requiredSkills,
            preferred_skills: preferredSkills
        },
        matchTimeoutMs
    );
}

module.exports = {
    isConfigured,
    getCircuitState,
    resetCircuitBreaker,
    parseResume,
    matchResumeToJob
};
