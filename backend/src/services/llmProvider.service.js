const AppError = require("../utils/AppError");
const logger = require("../config/logger");
const { trackUsageEvent, extractGeminiUsageMetadata } = require("./usageTracking.service");

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_TIMEOUT_MS = 45000;
// Keep server timeout 20s below frontend's 70s client timeout so cold starts + Career context
// DB lookups always finish in time to return a structured 504 LLM_TIMEOUT message.
const MAX_TIMEOUT_MS = 50000;
const MIN_RETRY_ATTEMPT_MS = 5000;
const MAX_OUTPUT_TOKENS = 2048;
const MAX_TRANSIENT_RETRIES = 2; // Up to 3 total attempts for temporary 503 UNAVAILABLE only
const BASE_RETRY_DELAY_MS = 800;
const VALID_THINKING_LEVELS = new Set(["LOW", "MEDIUM", "HIGH", "XHIGH"]);

function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal && signal.aborted) {
            const abortErr = new Error("Client aborted request");
            abortErr.name = "AbortError";
            return reject(abortErr);
        }
        const timer = setTimeout(() => {
            if (signal) signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            const abortErr = new Error("Client aborted request");
            abortErr.name = "AbortError";
            reject(abortErr);
        };
        if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
}

function getRetryDelayMs(attempt) {
    const exponential = BASE_RETRY_DELAY_MS * Math.pow(2, attempt);
    const jitter = Math.floor(Math.random() * 350);
    return exponential + jitter;
}

function getLlmConfig() {
    const provider = String(process.env.LLM_PROVIDER || "").trim().toLowerCase();
    const apiKey = String(process.env.LLM_API_KEY || "").trim();
    const model = String(process.env.LLM_MODEL || "").trim();
    const rawBaseUrl = String(process.env.LLM_BASE_URL || "").trim();
    const baseUrl = (rawBaseUrl || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/, "");

    const parsedTimeout = Number(process.env.LLM_TIMEOUT_MS);
    const timeoutMs =
        Number.isFinite(parsedTimeout) && parsedTimeout >= 2000
            ? Math.min(parsedTimeout, MAX_TIMEOUT_MS)
            : DEFAULT_TIMEOUT_MS;

    const rawThinking = String(process.env.LLM_THINKING_LEVEL || "").trim().toUpperCase();
    const thinkingLevel = VALID_THINKING_LEVELS.has(rawThinking) ? rawThinking : "";

    return { provider, apiKey, model, baseUrl, timeoutMs, thinkingLevel };
}

function getMissingConfigKeys() {
    const { provider, apiKey, model } = getLlmConfig();
    const missing = [];
    if (!provider) missing.push("LLM_PROVIDER");
    if (!apiKey) missing.push("LLM_API_KEY");
    if (!model) missing.push("LLM_MODEL");
    return missing;
}

function createClientCancelledError() {
    return new AppError("Request was cancelled before completion.", 499, "CLIENT_CANCELLED");
}

function scrubSecret(text, secret) {
    const raw = String(text || "");
    if (!secret) return raw;
    return raw.split(secret).join("[REDACTED]");
}

function isConfigured() {
    const { provider, apiKey, model } = getLlmConfig();
    return provider === "gemini" && Boolean(apiKey) && Boolean(model);
}

/**
 * Calls the official Gemini Developer API generateContent endpoint server-side only.
 * Passes the API key via the x-goog-api-key header (never in query string or responses).
 * Does NOT silently substitute another model if the configured model is missing or unavailable.
 */
async function callGeminiGenerateContent({ systemInstruction, messages, config, signal, meta = {}, responseMimeType = "", maxOutputTokens = MAX_OUTPUT_TOKENS }) {
    const { apiKey, model, baseUrl, timeoutMs } = config;
    const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
    const startedAt = Date.now();
    const feature = meta.feature || "ai_companion";
    const operation = meta.operation || "generate_content";
    let attemptsMade = 0;

    const recordGeminiUsage = ({ status, errorCode = "", usage = null }) => {
        // Record exactly one UsageEvent per logical Gemini call (never once per retry).
        void trackUsageEvent({
            service: "gemini_api",
            provider: "gemini",
            model,
            feature,
            operation,
            userId: meta.userId || null,
            organizationId: meta.organizationId || null,
            units: 1,
            unitType: "request",
            inputTokens: usage ? usage.inputTokens : null,
            outputTokens: usage ? usage.outputTokens : null,
            totalTokens: usage ? usage.totalTokens : null,
            durationMs: Math.max(0, Date.now() - startedAt),
            status,
            errorCode,
            idempotencyKey: meta.idempotencyKey || undefined,
            metadata: {
                attemptsMade,
                ...(usage && usage.thoughtsTokens != null ? { thoughtsTokens: usage.thoughtsTokens } : {})
            }
        });
    };

    // Gemini expects roles "user" and "model"
    const contents = messages
        .filter((m) => m && typeof m.content === "string" && m.content.trim())
        .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content.trim() }]
        }));

    if (contents.length === 0) {
        throw AppError.badRequest("At least one message is required.", undefined, "EMPTY_MESSAGE");
    }

    const generationConfig = {
        maxOutputTokens: Math.min(Math.max(256, Number(maxOutputTokens) || MAX_OUTPUT_TOKENS), 4096),
        ...(responseMimeType ? { responseMimeType } : {}),
        ...(config.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: config.thinkingLevel } }
            : {})
    };

    const requestBody = {
        system_instruction: {
            parts: [{ text: String(systemInstruction || "") }]
        },
        contents,
        generationConfig
    };

    const overallDeadline = Date.now() + timeoutMs;

    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt += 1) {
        if (signal && signal.aborted) {
            recordGeminiUsage({ status: "error", errorCode: "CLIENT_CANCELLED" });
            throw createClientCancelledError();
        }

        const remainingMs = overallDeadline - Date.now();
        if (remainingMs <= 500) {
            recordGeminiUsage({ status: "error", errorCode: "LLM_TIMEOUT" });
            throw new AppError(
                "The AI assistant took too long to respond. The configured AI model may be slow or busy right now — please try again.",
                504,
                "LLM_TIMEOUT"
            );
        }

        attemptsMade = attempt + 1;

        const controller = new AbortController();
        let timedOut = false;
        const onExternalAbort = () => controller.abort();
        if (signal) {
            signal.addEventListener("abort", onExternalAbort, { once: true });
        }
        const timeout = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, remainingMs);

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey
                },
                body: JSON.stringify(requestBody),
                signal: controller.signal
            });

            if (!response.ok) {
                let apiStatus = "";
                let apiMessage = "";
                try {
                    const errJson = await response.json();
                    apiStatus = String(errJson?.error?.status || "");
                    apiMessage = scrubSecret(errJson?.error?.message || "", apiKey).slice(0, 200);
                } catch {
                    apiStatus = "";
                }

                if (response.status === 429 || /RESOURCE_EXHAUSTED/i.test(apiStatus)) {
                    logger.warn("Gemini API quota or rate limit exceeded", { model, status: response.status });
                    throw new AppError(
                        "AI Companion quota or rate limit has been reached. Please try again shortly.",
                        429,
                        "LLM_QUOTA_EXCEEDED"
                    );
                }

                if (
                    response.status === 401 ||
                    response.status === 403 ||
                    /API_KEY_INVALID|PERMISSION_DENIED/i.test(apiMessage)
                ) {
                    logger.warn("Gemini API authentication rejected", { model, status: response.status });
                    throw new AppError(
                        "The server's Gemini API key was rejected or lacks permission. Please verify server configuration.",
                        502,
                        "LLM_AUTH_FAILED"
                    );
                }

                if (response.status === 404 || /NOT_FOUND/i.test(apiStatus)) {
                    logger.warn("Configured Gemini model is unavailable", { model, status: response.status });
                    throw new AppError(
                        `Configured Gemini model "${model}" is unavailable through the Gemini Developer API. No fallback model was substituted.`,
                        502,
                        "LLM_MODEL_UNAVAILABLE"
                    );
                }

                if (response.status === 503 || /UNAVAILABLE|OVERLOADED/i.test(apiStatus)) {
                    const delayMs = getRetryDelayMs(attempt);
                    const hasBudget =
                        !(signal && signal.aborted) &&
                        attempt < MAX_TRANSIENT_RETRIES &&
                        (overallDeadline - Date.now()) > delayMs + MIN_RETRY_ATTEMPT_MS;

                    if (hasBudget) {
                        logger.warn("Gemini model temporarily overloaded; retrying with backoff", {
                            model,
                            attempt: attempt + 1,
                            maxRetries: MAX_TRANSIENT_RETRIES,
                            retryInMs: delayMs
                        });
                        clearTimeout(timeout);
                        if (signal) signal.removeEventListener("abort", onExternalAbort);
                        try {
                            await sleep(delayMs, signal);
                        } catch {
                            throw createClientCancelledError();
                        }
                        continue;
                    }

                    logger.warn("Gemini model temporarily overloaded or unavailable", {
                        model,
                        status: response.status,
                        apiStatus: apiStatus || "UNAVAILABLE",
                        attemptsMade: attempt + 1
                    });
                    throw new AppError(
                        `Gemini model "${model}" is currently experiencing high demand. Please try again in a moment.`,
                        503,
                        "LLM_OVERLOADED"
                    );
                }

                logger.warn("Gemini API returned non-OK status", {
                    model,
                    status: response.status,
                    apiStatus: apiStatus || "unknown",
                    detail: apiMessage || undefined
                });
                throw new AppError(
                    "The AI provider returned an error. Please try again shortly.",
                    502,
                    "LLM_PROVIDER_ERROR"
                );
            }

            const data = await response.json();
            const usage = extractGeminiUsageMetadata(data);
            const candidate = Array.isArray(data?.candidates) ? data.candidates[0] : null;
            const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];

            // Exclude internal thinking parts when Gemini 4 Hydrogen includes them
            const replyText = parts
                .filter((part) => !part?.thought && typeof part?.text === "string")
                .map((part) => part.text)
                .join("")
                .trim();

            if (!replyText) {
                const blockReason = data?.promptFeedback?.blockReason || candidate?.finishReason || "empty";
                logger.warn("Gemini API returned empty content", { model, reason: blockReason });
                recordGeminiUsage({ status: "error", errorCode: "LLM_EMPTY_RESPONSE", usage });
                const emptyMsg =
                    blockReason === "MAX_TOKENS"
                        ? "The configured AI model used its output token budget before returning a reply. Try a shorter prompt or configure a faster model on the server."
                        : "The AI assistant could not generate a response for this prompt. Please rephrase and try again.";
                throw new AppError(emptyMsg, 502, "LLM_EMPTY_RESPONSE");
            }

            recordGeminiUsage({ status: "success", usage });

            return {
                text: replyText.slice(0, 12000),
                provider: "gemini",
                model,
                usage
            };
        } catch (err) {
            if (err instanceof AppError) {
                if (err.code !== "LLM_EMPTY_RESPONSE") {
                    recordGeminiUsage({ status: "error", errorCode: err.code || "LLM_PROVIDER_ERROR" });
                }
                throw err;
            }

            if (signal && signal.aborted && !timedOut) {
                recordGeminiUsage({ status: "error", errorCode: "CLIENT_CANCELLED" });
                throw createClientCancelledError();
            }

            if (err && err.name === "AbortError") {
                logger.warn("Gemini API request timed out", { model, timeoutMs, attempt: attempt + 1 });
                recordGeminiUsage({ status: "error", errorCode: "LLM_TIMEOUT" });
                throw new AppError(
                    "The AI assistant took too long to respond. The configured AI model may be slow or busy right now — please try again.",
                    504,
                    "LLM_TIMEOUT"
                );
            }

            logger.warn("Gemini API network error", {
                model,
                reason: scrubSecret(err?.message || "network_error", apiKey).slice(0, 120)
            });
            recordGeminiUsage({ status: "error", errorCode: "LLM_UNAVAILABLE" });
            throw new AppError(
                "Unable to reach the AI provider right now. Please try again shortly.",
                502,
                "LLM_UNAVAILABLE"
            );
        } finally {
            clearTimeout(timeout);
            if (signal) signal.removeEventListener("abort", onExternalAbort);
        }
    }
}

/**
 * Provider-agnostic entry point so additional LLM providers can be added later
 * without changing controllers, routes, or chat persistence logic.
 */
async function generateReply({ systemInstruction, messages, signal, meta = {}, responseMimeType = "", maxOutputTokens = MAX_OUTPUT_TOKENS }) {
    const config = getLlmConfig();

    if (!config.provider) {
        throw AppError.serviceUnavailable(
            "AI Companion is not configured on the server (missing LLM_PROVIDER environment variable).",
            "LLM_NOT_CONFIGURED"
        );
    }

    if (config.provider !== "gemini") {
        throw AppError.serviceUnavailable(
            `LLM provider "${config.provider}" is not supported yet.`,
            "LLM_PROVIDER_UNSUPPORTED"
        );
    }

    if (!config.apiKey) {
        throw AppError.serviceUnavailable(
            "AI Companion is not configured on the server (missing LLM_API_KEY environment variable).",
            "LLM_NOT_CONFIGURED"
        );
    }

    if (!config.model) {
        throw AppError.serviceUnavailable(
            "AI Companion is not configured on the server (missing LLM_MODEL environment variable).",
            "LLM_MODEL_NOT_CONFIGURED"
        );
    }

    return callGeminiGenerateContent({ systemInstruction, messages, config, signal, meta, responseMimeType, maxOutputTokens });
}

module.exports = {
    getLlmConfig,
    getMissingConfigKeys,
    isConfigured,
    generateReply
};
