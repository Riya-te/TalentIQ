jest.mock("../src/config/db", () => {
    const actual = jest.requireActual("../src/config/db");
    return {
        ...actual,
        getDBStatus: jest.fn()
    };
});

const fs = require("fs");
const path = require("path");
const os = require("os");
const dotenv = require("dotenv");
const request = require("supertest");
const { getDBStatus } = require("../src/config/db");
const { ENV_FILE_PATH } = require("../src/config/env");
const mlClient = require("../src/services/mlClient.service");
const app = require("../src/app");

describe("Health and routing foundation", () => {
    beforeEach(() => {
        getDBStatus.mockReturnValue({ ready: false, state: "disconnected" });
    });

    afterEach(() => {
        jest.clearAllMocks();
        jest.restoreAllMocks();
    });

    test("GET /api/health returns 200 and preserves legacy contract with request id", async () => {
        const res = await request(app).get("/api/health");

        expect(res.status).toBe(200);
        expect(res.headers["x-request-id"]).toBeTruthy();
        expect(res.body.success).toBe(true);
        expect(res.body.message).toBe("TalentIQ API is running");
        expect(res.body.data.status).toBe("ok");
        expect(typeof res.body.data.uptimeSeconds).toBe("number");
    });

    test("echoes a valid incoming x-request-id header", async () => {
        const customId = "req-test-12345678";
        const res = await request(app)
            .get("/api/health")
            .set("x-request-id", customId);

        expect(res.status).toBe(200);
        expect(res.headers["x-request-id"]).toBe(customId);
    });

    test("GET /api/health/ready returns 503 when MongoDB is disconnected", async () => {
        getDBStatus.mockReturnValue({ ready: false, state: "disconnected" });

        const res = await request(app).get("/api/health/ready");

        expect(res.status).toBe(503);
        expect(res.body.success).toBe(false);
        expect(res.body.data.dependencies.database).toEqual({
            ready: false,
            state: "disconnected"
        });
        expect(res.body.data.dependencies.mlService).toHaveProperty("configured");
        expect(res.body.data.dependencies.aiAssistant).toHaveProperty("configured");
    });

    test("GET /api/health/ready returns 200 when MongoDB is connected", async () => {
        getDBStatus.mockReturnValue({ ready: true, state: "connected" });

        const res = await request(app).get("/api/health/ready");

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.dependencies.database).toEqual({
            ready: true,
            state: "connected"
        });
    });

    test("GET /api/v1 returns version info", async () => {
        const res = await request(app).get("/api/v1");

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.version).toBe("v1");
    });

    test("unknown route returns 404 with standard error envelope", async () => {
        const res = await request(app).get("/api/v1/does-not-exist");

        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
        expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
    });

    test("malformed JSON body returns 400 INVALID_JSON", async () => {
        const res = await request(app)
            .post("/api/v1/test")
            .set("Content-Type", "application/json")
            .send("{ invalid json");

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe("INVALID_JSON");
    });

    test("GET /api/health/ready reports mlService.configured consistently with mlClient", async () => {
        const originalUrl = process.env.ML_SERVICE_URL;
        getDBStatus.mockReturnValue({ ready: true, state: "connected" });

        try {
            process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
            mlClient.resetCircuitBreaker();
            const configuredRes = await request(app).get("/api/health/ready");
            expect(configuredRes.status).toBe(200);
            expect(configuredRes.body.data.dependencies.mlService.configured).toBe(true);
            expect(configuredRes.body.data.dependencies.mlService.status).toBe("closed");

            process.env.ML_SERVICE_URL = "   ";
            const blankRes = await request(app).get("/api/health/ready");
            expect(blankRes.body.data.dependencies.mlService.configured).toBe(false);
            expect(blankRes.body.data.dependencies.mlService.status).toBe("not_configured");
        } finally {
            if (originalUrl === undefined) delete process.env.ML_SERVICE_URL;
            else process.env.ML_SERVICE_URL = originalUrl;
        }
    });

    test("ENV_FILE_PATH and server.js dotenv path both resolve to backend/.env regardless of process.cwd()", () => {
        const originalCwd = process.cwd();
        const expected = path.resolve(__dirname, "../.env");
        const serverDir = path.resolve(__dirname, "../src");
        const serverSrc = fs.readFileSync(path.join(serverDir, "server.js"), "utf8");
        const pathMatch = serverSrc.match(/path\.resolve\(\s*__dirname\s*,\s*["']([^"']+)["']\s*\)/);

        expect(pathMatch).not.toBeNull();
        expect(path.resolve(serverDir, pathMatch[1])).toBe(expected);

        try {
            process.chdir(os.tmpdir());
            expect(path.resolve(ENV_FILE_PATH)).toBe(expected);
            const result = dotenv.config({ path: ENV_FILE_PATH, quiet: true, override: false });
            expect(result.error).toBeUndefined();
        } finally {
            process.chdir(originalCwd);
        }
    });

    test("GET /api/health/ready reports aiAssistant.configured consistently with llmProvider", async () => {
        const keys = ["LLM_PROVIDER", "LLM_API_KEY", "LLM_MODEL"];
        const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
        getDBStatus.mockReturnValue({ ready: true, state: "connected" });

        try {
            process.env.LLM_PROVIDER = "gemini";
            process.env.LLM_API_KEY = "test-placeholder-key-not-real";
            process.env.LLM_MODEL = "gemini-4-hydrogen";

            const okRes = await request(app).get("/api/health/ready");
            expect(okRes.body.data.dependencies.aiAssistant).toEqual({
                configured: true,
                status: "configured",
                provider: "gemini",
                model: "gemini-4-hydrogen",
                missing: []
            });
            expect(JSON.stringify(okRes.body)).not.toContain("test-placeholder-key-not-real");

            delete process.env.LLM_MODEL;
            const incompleteRes = await request(app).get("/api/health/ready");
            expect(incompleteRes.body.data.dependencies.aiAssistant.configured).toBe(false);
            expect(incompleteRes.body.data.dependencies.aiAssistant.status).toBe("not_configured");
            expect(incompleteRes.body.data.dependencies.aiAssistant.missing).toEqual(["LLM_MODEL"]);
        } finally {
            for (const k of keys) {
                if (saved[k] === undefined) delete process.env[k];
                else process.env[k] = saved[k];
            }
        }
    });

    test("GET /api/health/ready reports Razorpay Test Mode readiness without exposing keys", async () => {
        const keys = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"];
        const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
        getDBStatus.mockReturnValue({ ready: true, state: "connected" });

        try {
            delete process.env.RAZORPAY_KEY_ID;
            delete process.env.RAZORPAY_KEY_SECRET;
            const missingRes = await request(app).get("/api/health/ready");
            expect(missingRes.body.data.dependencies.payments).toEqual({
                configured: false,
                testMode: false
            });

            process.env.RAZORPAY_KEY_ID = "rzp_test_placeholder123";
            process.env.RAZORPAY_KEY_SECRET = "placeholder_secret_never_leak";
            const okRes = await request(app).get("/api/health/ready");
            expect(okRes.body.data.dependencies.payments).toEqual({
                configured: true,
                testMode: true
            });
            const serialized = JSON.stringify(okRes.body);
            expect(serialized).not.toContain("rzp_test_placeholder123");
            expect(serialized).not.toContain("placeholder_secret_never_leak");
        } finally {
            for (const k of keys) {
                if (saved[k] === undefined) delete process.env[k];
                else process.env[k] = saved[k];
            }
        }
    });
});
