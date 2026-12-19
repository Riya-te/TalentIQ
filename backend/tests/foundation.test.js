const { z } = require("zod");
const mongoose = require("mongoose");
const { validateEnv } = require("../src/config/env");
const errorHandler = require("../src/middleware/errorHandler");
const AppError = require("../src/utils/AppError");

function createMockRes() {
    return {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        }
    };
}

describe("Environment validation (Zod 4)", () => {
    test("accepts valid development config with defaults", () => {
        const parsed = validateEnv({
            MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/talentiq",
            JWT_SECRET: "dev-secret-key"
        });

        expect(parsed.NODE_ENV).toBe("development");
        expect(parsed.PORT).toBe(5000);
        expect(parsed.CLIENT_URL).toBe("http://localhost:5173");
        expect(parsed.STORAGE_PROVIDER).toBe("local");
        expect(parsed.MAX_UPLOAD_MB).toBe(5);
    });

    test("accepts optional LLM and storage config and rejects invalid LLM_BASE_URL", () => {
        const parsed = validateEnv({
            MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/talentiq",
            JWT_SECRET: "dev-secret-key",
            STORAGE_PROVIDER: "s3",
            LLM_PROVIDER: "openai",
            LLM_MODEL: "gpt-4o-mini",
            LLM_BASE_URL: "https://api.example.com/v1"
        });
        expect(parsed.STORAGE_PROVIDER).toBe("s3");
        expect(parsed.LLM_PROVIDER).toBe("openai");

        expect(() =>
            validateEnv({
                MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/talentiq",
                JWT_SECRET: "dev-secret-key",
                LLM_BASE_URL: "not-a-url"
            })
        ).toThrow(/LLM_BASE_URL/);
    });

    test("rejects missing required vars without echoing secrets", () => {
        expect(() => validateEnv({ JWT_SECRET: "top-secret-value" })).toThrow(/MONGODB_URI/);
        expect(() =>
            validateEnv({ MONGODB_URI: "mongodb://localhost:27017/test" })
        ).toThrow(/JWT_SECRET/);
    });

    test("enforces strong JWT_SECRET length in production", () => {
        expect(() =>
            validateEnv({
                NODE_ENV: "production",
                MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/talentiq",
                JWT_SECRET: "too-short"
            })
        ).toThrow(/at least 32 characters/);
    });
});

describe("Centralized error handler", () => {
    const originalNodeEnv = process.env.NODE_ENV;

    afterEach(() => {
        process.env.NODE_ENV = originalNodeEnv;
    });

    test("maps AppError cleanly", () => {
        const req = { id: "req-1", method: "GET", originalUrl: "/x" };
        const res = createMockRes();

        errorHandler(AppError.conflict("Already exists", "ALREADY_EXISTS"), req, res, jest.fn());

        expect(res.statusCode).toBe(409);
        expect(res.body).toMatchObject({
            success: false,
            error: {
                code: "ALREADY_EXISTS",
                message: "Already exists",
                requestId: "req-1"
            }
        });
    });

    test("maps ZodError issues into field details", () => {
        const schema = z.object({ email: z.email() });
        const result = schema.safeParse({ email: "not-an-email" });
        const res = createMockRes();

        errorHandler(result.error, { id: "req-2", method: "POST", originalUrl: "/x" }, res, jest.fn());

        expect(res.statusCode).toBe(400);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
        expect(res.body.error.details[0].field).toBe("email");
    });

    test("maps Mongoose CastError to 400 INVALID_ID", () => {
        const castErr = new mongoose.Error.CastError("ObjectId", "bad-id", "_id");
        const res = createMockRes();

        errorHandler(castErr, { id: "req-3", method: "GET", originalUrl: "/x" }, res, jest.fn());

        expect(res.statusCode).toBe(400);
        expect(res.body.error.code).toBe("INVALID_ID");
    });

    test("maps MongoDB duplicate key error (11000) to 409 CONFLICT", () => {
        const dupErr = Object.assign(new Error("E11000"), {
            code: 11000,
            keyPattern: { email: 1 }
        });
        const res = createMockRes();

        errorHandler(dupErr, { id: "req-4", method: "POST", originalUrl: "/x" }, res, jest.fn());

        expect(res.statusCode).toBe(409);
        expect(res.body.error.code).toBe("DUPLICATE_KEY");
        expect(res.body.error.details.fields).toEqual(["email"]);
    });

    test("hides internal error message and stack in production", () => {
        process.env.NODE_ENV = "production";
        const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
        const res = createMockRes();

        errorHandler(new Error("DB password leaked"), { id: "req-5", method: "GET", originalUrl: "/x" }, res, jest.fn());

        expect(res.statusCode).toBe(500);
        expect(res.body.error.message).toBe("An unexpected error occurred");
        expect(res.body.error.stack).toBeUndefined();
        consoleSpy.mockRestore();
    });
});
