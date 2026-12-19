jest.mock("../src/config/db", () => {
    const actual = jest.requireActual("../src/config/db");
    return {
        ...actual,
        getDBStatus: jest.fn()
    };
});

const request = require("supertest");
const { getDBStatus } = require("../src/config/db");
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
});
