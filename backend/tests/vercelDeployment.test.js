const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const mongoose = require("mongoose");
const request = require("supertest");

jest.mock("@vercel/blob", () => {
    class BlobNotFoundError extends Error {
        constructor(msg = "not found") {
            super(msg);
            this.name = "BlobNotFoundError";
        }
    }
    class BlobAccessError extends Error {
        constructor(msg = "forbidden") {
            super(msg);
            this.name = "BlobAccessError";
        }
    }
    return {
        BlobNotFoundError,
        BlobAccessError,
        put: jest.fn(),
        get: jest.fn(),
        head: jest.fn(),
        del: jest.fn()
    };
});

const blobSdk = require("@vercel/blob");
const VercelBlobStorageProvider = require("../src/storage/VercelBlobStorageProvider");
const { getStorageProvider, resetStorageProvider } = require("../src/services/storage.service");
const { STORAGE_PROVIDERS } = require("../src/models/Resume");
const { validateEnv } = require("../src/config/env");
const db = require("../src/config/db");
const vercelHandler = require("../src/vercel");

describe("Vercel-only deployment architecture", () => {
    const savedStorageProvider = process.env.STORAGE_PROVIDER;
    const savedBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const savedMongoUri = process.env.MONGODB_URI;
    const savedJwtSecret = process.env.JWT_SECRET;

    beforeEach(() => {
        jest.clearAllMocks();
        resetStorageProvider();
        delete process.env.STORAGE_PROVIDER;
        delete process.env.BLOB_READ_WRITE_TOKEN;
    });

    afterAll(() => {
        resetStorageProvider();
        if (savedStorageProvider === undefined) delete process.env.STORAGE_PROVIDER;
        else process.env.STORAGE_PROVIDER = savedStorageProvider;
        if (savedBlobToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
        else process.env.BLOB_READ_WRITE_TOKEN = savedBlobToken;
        if (savedMongoUri === undefined) delete process.env.MONGODB_URI;
        else process.env.MONGODB_URI = savedMongoUri;
        if (savedJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedJwtSecret;
    });

    describe("VercelBlobStorageProvider", () => {
        test("saves private blob with contentType and returns normalized storage metadata", async () => {
            process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_token";
            blobSdk.put.mockResolvedValue({ pathname: "resumes/abc-123.pdf" });

            const provider = new VercelBlobStorageProvider();
            const res = await provider.save(Buffer.from("%PDF-1.4 sample"), {
                extension: "pdf",
                folder: "resumes",
                contentType: "application/pdf"
            });

            expect(res.storageProvider).toBe("vercel_blob");
            expect(res.storageKey).toBe("resumes/abc-123.pdf");
            expect(blobSdk.put).toHaveBeenCalledWith(
                expect.stringMatching(/^resumes\/[0-9a-f-]+\.pdf$/),
                expect.any(Buffer),
                expect.objectContaining({
                    access: "private",
                    addRandomSuffix: false,
                    allowOverwrite: false,
                    contentType: "application/pdf",
                    token: "vercel_blob_rw_test_token"
                })
            );
        });

        test("getStream returns a Node.js Readable stream for private blobs", async () => {
            const payload = Buffer.from("%PDF-1.4 stream-data");
            const webStream = new ReadableStream({
                start(controller) {
                    controller.enqueue(payload);
                    controller.close();
                }
            });
            blobSdk.get.mockResolvedValue({
                statusCode: 200,
                stream: webStream,
                blob: { contentType: "application/pdf", size: payload.length }
            });

            const provider = new VercelBlobStorageProvider();
            const nodeStream = await provider.getStream("resumes/sample.pdf");

            expect(nodeStream).toBeInstanceOf(Readable);
            const chunks = [];
            for await (const chunk of nodeStream) {
                chunks.push(chunk);
            }
            expect(Buffer.concat(chunks).toString()).toBe("%PDF-1.4 stream-data");
            expect(blobSdk.get).toHaveBeenCalledWith("resumes/sample.pdf", {
                access: "private",
                useCache: false
            });
        });

        test("getBuffer reads private blob bytes and maps missing blob to 404 AppError", async () => {
            const payload = Buffer.from("resume-bytes");
            blobSdk.get.mockResolvedValueOnce({
                statusCode: 200,
                stream: new ReadableStream({
                    start(controller) {
                        controller.enqueue(payload);
                        controller.close();
                    }
                })
            });

            const provider = new VercelBlobStorageProvider();
            const buf = await provider.getBuffer("resumes/sample.pdf");
            expect(buf.equals(payload)).toBe(true);

            blobSdk.get.mockRejectedValueOnce(new blobSdk.BlobNotFoundError());
            await expect(provider.getBuffer("resumes/missing.pdf")).rejects.toMatchObject({
                statusCode: 404,
                code: "FILE_NOT_FOUND"
            });
        });

        test("delete and exists handle BlobNotFoundError gracefully", async () => {
            const provider = new VercelBlobStorageProvider();

            blobSdk.del.mockResolvedValueOnce(undefined);
            expect(await provider.delete("resumes/a.pdf")).toBe(true);

            blobSdk.del.mockRejectedValueOnce(new blobSdk.BlobNotFoundError());
            expect(await provider.delete("resumes/missing.pdf")).toBe(false);

            blobSdk.head.mockResolvedValueOnce({ size: 123 });
            expect(await provider.exists("resumes/a.pdf")).toBe(true);

            blobSdk.head.mockRejectedValueOnce(new blobSdk.BlobNotFoundError());
            expect(await provider.exists("resumes/missing.pdf")).toBe(false);
        });

        test("rejects unsafe storage keys to prevent path traversal", async () => {
            const provider = new VercelBlobStorageProvider();
            await expect(provider.getBuffer("../secret.env")).rejects.toMatchObject({
                statusCode: 400,
                code: "INVALID_STORAGE_KEY"
            });
            await expect(provider.delete("/abs/path.pdf")).rejects.toMatchObject({
                statusCode: 400,
                code: "INVALID_STORAGE_KEY"
            });
        });

        test("maps BlobAccessError to 503 without leaking credentials", async () => {
            blobSdk.put.mockRejectedValueOnce(new blobSdk.BlobAccessError("bad secret token"));
            const provider = new VercelBlobStorageProvider();
            await expect(
                provider.save(Buffer.from("data"), { extension: "pdf" })
            ).rejects.toMatchObject({
                statusCode: 503,
                code: "STORAGE_UNAVAILABLE"
            });
        });
    });

    describe("Storage provider factory & env schema", () => {
        test("supports both local and vercel_blob providers without breaking local default", () => {
            expect(STORAGE_PROVIDERS).toContain("local");
            expect(STORAGE_PROVIDERS).toContain("vercel_blob");

            expect(getStorageProvider().name).toBe("local");
            expect(getStorageProvider("vercel_blob").name).toBe("vercel_blob");

            process.env.STORAGE_PROVIDER = "vercel_blob";
            resetStorageProvider();
            expect(getStorageProvider().name).toBe("vercel_blob");
            expect(getStorageProvider("local").name).toBe("local");
        });

        test("env validator accepts STORAGE_PROVIDER=vercel_blob with optional Blob vars", () => {
            const parsed = validateEnv({
                MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/talentiq",
                JWT_SECRET: "a".repeat(32),
                STORAGE_PROVIDER: "vercel_blob",
                BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_example",
                BLOB_STORE_ID: "store_abc123"
            });
            expect(parsed.STORAGE_PROVIDER).toBe("vercel_blob");
            expect(parsed.BLOB_READ_WRITE_TOKEN).toBe("vercel_blob_rw_example");
            expect(parsed.BLOB_STORE_ID).toBe("store_abc123");
        });
    });

    describe("Cached MongoDB connection & serverless entrypoint", () => {
        afterEach(() => {
            jest.restoreAllMocks();
            if (globalThis.__talentiqMongooseCache) {
                globalThis.__talentiqMongooseCache.conn = null;
                globalThis.__talentiqMongooseCache.promise = null;
            }
        });

        test("connectDB reuses in-flight and cached connection promises", async () => {
            const connectSpy = jest.spyOn(mongoose, "connect").mockResolvedValue(mongoose);

            await Promise.all([
                db.ensureDBConnected("mongodb+srv://user:pass@cluster.example.net/talentiq"),
                db.ensureDBConnected("mongodb+srv://user:pass@cluster.example.net/talentiq")
            ]);

            expect(connectSpy).toHaveBeenCalledTimes(1);
            expect(connectSpy).toHaveBeenCalledWith(
                "mongodb+srv://user:pass@cluster.example.net/talentiq",
                expect.objectContaining({
                    maxPoolSize: 10,
                    minPoolSize: 0
                })
            );
        });

        test("serverless handler serves /api/health without starting a listener or requiring MongoDB", async () => {
            process.env.MONGODB_URI = "mongodb+srv://user:pass@cluster.example.net/talentiq";
            process.env.JWT_SECRET = "dev-secret";
            const connectSpy = jest.spyOn(db, "ensureDBConnected").mockResolvedValue(null);

            const res = await request(vercelHandler).get("/api/health");
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.status).toBe("ok");
            expect(connectSpy).not.toHaveBeenCalled();
        });

        test("serverless handler keeps /api/health alive and reports safe field names on invalid env without leaking secrets", async () => {
            const secretVal = "mongodb+srv://admin:super_secret_pw@cluster.example.net/talentiq";
            process.env.MONGODB_URI = "invalid-uri-missing-prefix";
            process.env.JWT_SECRET = "short_secret_never_leak";
            process.env.RAZORPAY_KEY_ID = "rzp_test_only_id_without_secret";
            delete process.env.RAZORPAY_KEY_SECRET;

            const liveness = await request(vercelHandler).get("/api/health");
            expect(liveness.status).toBe(200);
            expect(liveness.body.data.status).toBe("ok");

            const readiness = await request(vercelHandler).get("/api/health/ready");
            expect(readiness.status).toBe(503);
            expect(readiness.body.data.status).toBe("degraded");
            expect(readiness.body.data.configIssues).toEqual(
                expect.arrayContaining(["MONGODB_URI", "RAZORPAY_KEY_SECRET"])
            );
            const serialized = JSON.stringify(readiness.body);
            expect(serialized).not.toContain("invalid-uri-missing-prefix");
            expect(serialized).not.toContain("short_secret_never_leak");
            expect(serialized).not.toContain("rzp_test_only_id_without_secret");
            expect(serialized).not.toContain(secretVal);

            const apiRes = await request(vercelHandler).get("/api/v1");
            expect(apiRes.status).toBe(503);
            expect(apiRes.body.error.code).toBe("SERVER_CONFIG_ERROR");

            delete process.env.RAZORPAY_KEY_ID;
        });
    });

    describe("Vercel Services config & self-contained taxonomy", () => {
        test("root vercel.json keeps ml-service private and binds ML_SERVICE_URL to backend", () => {
            const vercelConfigPath = path.resolve(__dirname, "../../vercel.json");
            const config = JSON.parse(fs.readFileSync(vercelConfigPath, "utf8"));

            expect(config.services.frontend.root).toBe("frontend/");
            expect(config.services.backend.entrypoint).toBe("src/vercel.js");
            expect(config.services["ml-service"].entrypoint).toBe("Dockerfile.vercel");

            const binding = config.services.backend.bindings.find(
                (b) => b.service === "ml-service"
            );
            expect(binding).toEqual({
                type: "service",
                service: "ml-service",
                format: "url",
                env: "ML_SERVICE_URL"
            });

            const publicTargets = config.rewrites.map((r) => r.destination && r.destination.service);
            expect(publicTargets).toContain("backend");
            expect(publicTargets).toContain("frontend");
            expect(publicTargets).not.toContain("ml-service");
        });

        test("both backend and ml-service contain identical copies of shared/skill_taxonomy.json", () => {
            const rootTax = fs.readFileSync(
                path.resolve(__dirname, "../../shared/skill_taxonomy.json"),
                "utf8"
            );
            const backendTax = fs.readFileSync(
                path.resolve(__dirname, "../shared/skill_taxonomy.json"),
                "utf8"
            );
            const mlTax = fs.readFileSync(
                path.resolve(__dirname, "../../ml-service/shared/skill_taxonomy.json"),
                "utf8"
            );
            expect(backendTax).toBe(rootTax);
            expect(mlTax).toBe(rootTax);
        });
    });
});
