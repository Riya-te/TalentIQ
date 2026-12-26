const path = require("path");
const { z } = require("zod");

const ENV_FILE_PATH = path.resolve(__dirname, "../../.env");

const optionalNonEmptyString = z
    .string()
    .trim()
    .transform((val) => (val === "" ? undefined : val))
    .optional();

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_URL: z.string().trim().url().default("http://localhost:5173"),
    TRUST_PROXY: z
        .string()
        .trim()
        .transform((val) => (val === "" ? undefined : val))
        .optional()
        .refine(
            (val) =>
                val === undefined ||
                val === "true" ||
                val === "false" ||
                /^\d+$/.test(val),
            "TRUST_PROXY must be 'true', 'false', or a non-negative integer hop count (e.g. 1)"
        ),
    COOKIE_SAME_SITE: z
        .string()
        .trim()
        .toLowerCase()
        .transform((val) => (val === "" ? undefined : val))
        .optional()
        .refine(
            (val) => val === undefined || ["strict", "lax", "none"].includes(val),
            "COOKIE_SAME_SITE must be one of: strict, lax, none"
        ),
    MONGODB_URI: z
        .string()
        .trim()
        .min(1, "MONGODB_URI is required")
        .refine(
            (val) => val.startsWith("mongodb://") || val.startsWith("mongodb+srv://"),
            "MONGODB_URI must start with mongodb:// or mongodb+srv://"
        ),
    JWT_SECRET: z.string().trim().min(1, "JWT_SECRET is required"),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().default("15m"),
    JWT_REFRESH_SECRET: optionalNonEmptyString,
    JWT_REFRESH_EXPIRES_IN: z.string().trim().default("7d"),
    ML_SERVICE_URL: optionalNonEmptyString.refine(
        (val) => !val || /^https?:\/\//.test(val),
        "ML_SERVICE_URL must be a valid http(s) URL"
    ),
    ML_SERVICE_API_KEY: optionalNonEmptyString,
    ML_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),
    SKILL_TAXONOMY_PATH: optionalNonEmptyString,
    LLM_PROVIDER: optionalNonEmptyString,
    LLM_API_KEY: optionalNonEmptyString,
    LLM_MODEL: optionalNonEmptyString,
    LLM_BASE_URL: optionalNonEmptyString.refine(
        (val) => !val || /^https?:\/\//.test(val),
        "LLM_BASE_URL must be a valid http(s) URL"
    ),
    LLM_TIMEOUT_MS: z.coerce.number().int().min(2000).max(90000).default(45000),
    YOUTUBE_API_KEY: optionalNonEmptyString,
    YOUTUBE_CACHE_TTL_MS: z.coerce.number().int().positive().default(6 * 60 * 60 * 1000),
    RAZORPAY_KEY_ID: optionalNonEmptyString,
    RAZORPAY_KEY_SECRET: optionalNonEmptyString,
    RAZORPAY_WEBHOOK_SECRET: optionalNonEmptyString,
    STORAGE_PROVIDER: z.enum(["local", "vercel_blob", "s3"]).default("local"),
    BLOB_READ_WRITE_TOKEN: optionalNonEmptyString,
    BLOB_STORE_ID: optionalNonEmptyString,
    UPLOAD_DIR: z.string().trim().default("uploads"),
    MAX_UPLOAD_MB: z.coerce.number().positive().max(25).default(5),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(200),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info")
}).superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
        if (data.JWT_SECRET.length < 32) {
            ctx.addIssue({
                code: "custom",
                path: ["JWT_SECRET"],
                message: "JWT_SECRET must be at least 32 characters in production"
            });
        }
        if (data.JWT_REFRESH_SECRET && data.JWT_REFRESH_SECRET.length < 32) {
            ctx.addIssue({
                code: "custom",
                path: ["JWT_REFRESH_SECRET"],
                message: "JWT_REFRESH_SECRET must be at least 32 characters in production"
            });
        }
    }

    if (Boolean(data.RAZORPAY_KEY_ID) !== Boolean(data.RAZORPAY_KEY_SECRET)) {
        ctx.addIssue({
            code: "custom",
            path: [data.RAZORPAY_KEY_ID ? "RAZORPAY_KEY_SECRET" : "RAZORPAY_KEY_ID"],
            message: "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured together"
        });
    }
});

let cachedEnv = null;

/**
 * Validates environment variables strictly using Zod 4.
 * Throws a readable Error listing all invalid/missing keys (without logging secret values).
 */
function validateEnv(source = process.env) {
    const parsed = envSchema.safeParse(source);

    if (!parsed.success) {
        const formatted = z.flattenError(parsed.error);
        const issues = Object.entries(formatted.fieldErrors)
            .map(([key, messages]) => `  - ${key}: ${(messages || []).join(", ")}`)
            .join("\n");

        throw new Error(`Invalid environment configuration:\n${issues}`);
    }

    return parsed.data;
}

/**
 * Returns only invalid/missing environment variable names and safe Zod messages.
 * Never returns environment variable values, secrets, or connection strings.
 */
function getEnvValidationIssues(source = process.env) {
    const parsed = envSchema.safeParse(source);
    if (parsed.success) return [];

    const formatted = z.flattenError(parsed.error);
    return Object.entries(formatted.fieldErrors).map(([field, messages]) => ({
        field,
        message: (messages || []).join(", ")
    }));
}

function getEnv() {
    if (!cachedEnv) {
        cachedEnv = validateEnv(process.env);
    }
    return cachedEnv;
}

function resetEnvCache() {
    cachedEnv = null;
}

module.exports = {
    ENV_FILE_PATH,
    validateEnv,
    getEnvValidationIssues,
    getEnv,
    resetEnvCache
};
