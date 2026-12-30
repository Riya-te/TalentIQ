process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");
const mockEvents = [];
const mockIdempotencyKeys = new Set();
const mockStore = {
    users: new Map(),
    orgs: new Map(),
    jobs: new Map(),
    applications: new Map(),
    payments: new Map(),
    refunds: new Map(),
    invoices: new Map(),
    expenses: new Map(),
    resumes: new Map(),
    auditLogs: new Map(),
    invitations: new Map(),
    refreshTokens: new Map()
};

let mockUsageCreateBehavior = null;

function mockOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockMatches(doc, query = {}) {
    return Object.entries(query || {}).every(([k, cond]) => {
        if (k === "$or") return cond.some((sub) => mockMatches(doc, sub));
        const val = doc[k];
        if (cond instanceof RegExp) return cond.test(String(val ?? ""));
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$gte" in cond && !(val >= cond.$gte)) return false;
            if ("$lte" in cond && !(val <= cond.$lte)) return false;
            if ("$exists" in cond && Boolean(val !== undefined) !== cond.$exists) return false;
            return true;
        }
        return String(val) === String(cond);
    });
}

function mockWrap(map, raw) {
    if (!raw) return null;
    const obj = { ...raw };
    obj.save = async function save() {
        const next = { ...raw, ...this, updatedAt: new Date() };
        delete next.save;
        delete next.toJSON;
        map.set(String(next._id), next);
        return this;
    };
    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        return copy;
    };
    return obj;
}

function mockQueryFromArray(rowsFn, single, query) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    const exec = async () => {
        let rows = rowsFn().filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        return single ? (rows[0] || null) : rows;
    };
    const q = {
        select: () => q,
        populate: () => q,
        sort: (s) => { sortObj = s; return q; },
        skip: (n) => { skipN = n; return q; },
        limit: (n) => { limitN = n; return q; },
        lean: () => exec(),
        then: (res, rej) => exec().then(res, rej)
    };
    return q;
}

function mockMakeMapModel(map, defaults = {}) {
    return {
        find: (q = {}) => mockQueryFromArray(() => [...map.values()].map((r) => mockWrap(map, r)), false, q),
        findOne: (q = {}) => mockQueryFromArray(() => [...map.values()].map((r) => mockWrap(map, r)), true, q),
        findById: (id) => mockQueryFromArray(() => [...map.values()].map((r) => mockWrap(map, r)), true, { _id: id }),
        countDocuments: async (q = {}) => [...map.values()].filter((d) => mockMatches(d, q)).length,
        create: async (data) => {
            const doc = { _id: mockOid(), createdAt: new Date(), updatedAt: new Date(), ...defaults, ...data };
            map.set(String(doc._id), doc);
            return mockWrap(map, doc);
        },
        updateMany: async (q, update) => {
            let count = 0;
            for (const doc of map.values()) {
                if (mockMatches(doc, q) && update.$set) {
                    Object.assign(doc, update.$set);
                    count += 1;
                }
            }
            return { modifiedCount: count };
        },
        deleteOne: async (q) => {
            for (const [key, doc] of map.entries()) {
                if (mockMatches(doc, q)) {
                    map.delete(key);
                    return { deletedCount: 1 };
                }
            }
            return { deletedCount: 0 };
        },
        findByIdAndDelete: async (id) => {
            const doc = map.get(String(id));
            if (!doc) return null;
            map.delete(String(id));
            return mockWrap(map, doc);
        }
    };
}

jest.mock("../src/models/UsageEvent", () => ({
    USAGE_SERVICES: ["gemini_api", "ml_service", "storage", "youtube_api", "database"],
    USAGE_STATUSES: ["success", "error", "fallback"],
    UsageEvent: {
        create: async (data) => {
            if (mockUsageCreateBehavior) {
                return mockUsageCreateBehavior(data);
            }
            if (data.idempotencyKey && mockIdempotencyKeys.has(data.idempotencyKey)) {
                const dup = new Error("E11000 duplicate key error");
                dup.code = 11000;
                throw dup;
            }
            if (data.idempotencyKey) mockIdempotencyKeys.add(data.idempotencyKey);
            const doc = { _id: mockOid(), createdAt: new Date(), updatedAt: new Date(), ...data };
            mockEvents.push(doc);
            return doc;
        },
        find: (q = {}) => mockQueryFromArray(() => [...mockEvents], false, q),
        countDocuments: async (q = {}) => mockEvents.filter((d) => mockMatches(d, q)).length
    }
}));

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: mockMakeMapModel(mockStore.users, { status: "active", tokenVersion: 0 })
}));
jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    ORGANIZATION_VERIFICATION_STATUSES: ["unverified", "pending", "verified"],
    Organization: mockMakeMapModel(mockStore.orgs, { status: "active", verificationStatus: "unverified" })
}));
jest.mock("../src/models/Invitation", () => ({
    INVITATION_STATUSES: ["pending", "accepted", "revoked", "expired"],
    Invitation: mockMakeMapModel(mockStore.invitations, { status: "pending" })
}));
jest.mock("../src/models/Job", () => ({
    JOB_STATUSES: ["draft", "published", "closed", "archived"],
    EMPLOYMENT_TYPES: ["full_time", "part_time", "contract", "internship", "temporary"],
    WORKPLACE_TYPES: ["onsite", "remote", "hybrid"],
    EXPERIENCE_LEVELS: ["entry", "mid", "senior", "lead", "executive"],
    Job: mockMakeMapModel(mockStore.jobs, { status: "draft" })
}));
jest.mock("../src/models/Application", () => ({
    APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "rejected", "interview", "hired", "withdrawn"],
    ACTIVE_APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "interview", "hired", "rejected"],
    Application: mockMakeMapModel(mockStore.applications, { status: "submitted" })
}));
jest.mock("../src/models/Payment", () => ({
    PAYMENT_STATUSES: ["created", "verified", "captured", "failed", "refunded"],
    ACTIVE_PREMIUM_STATUSES: ["verified", "captured"],
    Payment: mockMakeMapModel(mockStore.payments, { status: "created", refundedAmount: 0, currency: "INR" })
}));
jest.mock("../src/models/Refund", () => ({
    REFUND_STATUSES: ["recorded", "processed", "failed"],
    Refund: mockMakeMapModel(mockStore.refunds, { status: "recorded", isTestMode: true, currency: "INR" })
}));
jest.mock("../src/models/Invoice", () => ({
    Invoice: mockMakeMapModel(mockStore.invoices, { isTestMode: true, currency: "INR" })
}));
jest.mock("../src/models/Expense", () => ({
    EXPENSE_CATEGORIES: ["hosting", "database", "ai_api", "ml_service", "storage", "payment_fees", "domain", "other"],
    EXPENSE_ENTRY_SOURCES: ["manual", "imported"],
    Expense: mockMakeMapModel(mockStore.expenses, { isEstimated: true, entrySource: "manual", currency: "INR" })
}));
jest.mock("../src/models/AuditLog", () => ({
    AuditLog: mockMakeMapModel(mockStore.auditLogs, { severity: "info" })
}));
jest.mock("../src/models/RefreshToken", () => ({
    RefreshToken: mockMakeMapModel(mockStore.refreshTokens, { revokedAt: null })
}));
jest.mock("../src/models/Resume", () => ({
    ALLOWED_RESUME_MIME_TYPES: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ],
    Resume: mockMakeMapModel(mockStore.resumes, { fileSize: 0, storageProvider: "local" })
}));
jest.mock("../src/models/CandidateProfile", () => ({
    CandidateProfile: { findOne: async () => null },
    calculateProfileCompletion: () => 0
}));

const request = require("supertest");
const fs = require("fs");
const os = require("os");
const path = require("path");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const llmProvider = require("../src/services/llmProvider.service");
const mlClient = require("../src/services/mlClient.service");
const storageService = require("../src/services/storage.service");
const { sanitizeUsageMetadata, trackUsageEvent } = require("../src/services/usageTracking.service");

const flushAsync = () => new Promise((r) => setImmediate(r));

describe("Automatic Usage Tracking & Super Admin Costs Analytics", () => {
    const origFetch = global.fetch;
    const origEnv = { ...process.env };
    let tmpUploadDir;
    let superAdmin;
    let candidate;
    let superToken;
    let candToken;

    beforeEach(() => {
        mockEvents.length = 0;
        mockIdempotencyKeys.clear();
        mockUsageCreateBehavior = null;
        for (const m of Object.values(mockStore)) m.clear();
        mlClient.resetCircuitBreaker();
        storageService.resetStorageProvider();

        tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "tiq-usage-"));
        process.env.UPLOAD_DIR = tmpUploadDir;
        process.env.STORAGE_PROVIDER = "local";
        process.env.LLM_PROVIDER = "gemini";
        process.env.LLM_API_KEY = "AIza-fake-secret-do-not-store";
        process.env.LLM_MODEL = "gemini-3.1-flash-lite";
        process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
        process.env.ML_SERVICE_API_KEY = "internal-ml-secret-key";

        superAdmin = { _id: mockOid(), fullName: "Owner", email: "owner@tiq.test", role: "super_admin", organizationId: null, status: "active", tokenVersion: 0 };
        candidate = { _id: mockOid(), fullName: "Cand", email: "cand@tiq.test", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };
        mockStore.users.set(String(superAdmin._id), superAdmin);
        mockStore.users.set(String(candidate._id), candidate);
        superToken = signAccessToken(superAdmin);
        candToken = signAccessToken(candidate);
    });

    afterEach(() => {
        global.fetch = origFetch;
        process.env = { ...origEnv };
        fs.rmSync(tmpUploadDir, { recursive: true, force: true });
    });

    test("tracks successful Gemini call with real token metadata and zero prompts/secrets", async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [{ content: { parts: [{ text: "Hello candidate!" }] } }],
                usageMetadata: {
                    promptTokenCount: 42,
                    candidatesTokenCount: 18,
                    thoughtsTokenCount: 5,
                    totalTokenCount: 65
                }
            })
        });

        const reply = await llmProvider.generateReply({
            systemInstruction: "Top secret system prompt",
            messages: [{ role: "user", content: "My private resume text here" }],
            meta: { feature: "ai_companion_career", operation: "chat_reply", userId: candidate._id }
        });
        await flushAsync();

        expect(reply.text).toBe("Hello candidate!");
        expect(mockEvents).toHaveLength(1);
        const ev = mockEvents[0];
        expect(ev.service).toBe("gemini_api");
        expect(ev.provider).toBe("gemini");
        expect(ev.model).toBe("gemini-3.1-flash-lite");
        expect(ev.feature).toBe("ai_companion_career");
        expect(ev.status).toBe("success");
        expect(ev.inputTokens).toBe(42);
        expect(ev.outputTokens).toBe(18);
        expect(ev.totalTokens).toBe(65);
        expect(ev.metadata.thoughtsTokens).toBe(5);
        expect(ev.estimatedCostPaise).toBeNull();
        expect(JSON.stringify(ev)).not.toContain("AIza-fake-secret");
        expect(JSON.stringify(ev)).not.toContain("private resume text");
    });

    test("records ONE Gemini event across transient 503 retries and survives tracking failure", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce({
                ok: false,
                status: 503,
                json: async () => ({ error: { status: "UNAVAILABLE", message: "Busy" } })
            })
            .mockResolvedValueOnce({
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [{ content: { parts: [{ text: "Recovered!" }] } }]
                })
            });

        const reply = await llmProvider.generateReply({
            systemInstruction: "Study",
            messages: [{ role: "user", content: "Explain BFS" }],
            meta: { feature: "ai_companion_study", operation: "chat_reply" }
        });
        await flushAsync();

        expect(reply.text).toBe("Recovered!");
        expect(mockEvents).toHaveLength(1);
        expect(mockEvents[0].status).toBe("success");
        expect(mockEvents[0].inputTokens).toBeNull();
        expect(mockEvents[0].totalTokens).toBeNull();
        expect(mockEvents[0].metadata.attemptsMade).toBe(2);

        // Tracking failure must NOT break Gemini response
        mockUsageCreateBehavior = async () => {
            throw new Error("DB down");
        };
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ candidates: [{ content: { parts: [{ text: "Still works" }] } }] })
        });
        const okReply = await llmProvider.generateReply({
            systemInstruction: "Study",
            messages: [{ role: "user", content: "Hi" }]
        });
        expect(okReply.text).toBe("Still works");
    });

    test("tracks failed Gemini requests with sanitized errorCode", async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 429,
            json: async () => ({ error: { status: "RESOURCE_EXHAUSTED", message: "Rate limit" } })
        });

        await expect(
            llmProvider.generateReply({
                systemInstruction: "Career",
                messages: [{ role: "user", content: "Hi" }],
                meta: { feature: "ai_companion_career" }
            })
        ).rejects.toMatchObject({ code: "LLM_QUOTA_EXCEEDED" });
        await flushAsync();

        expect(mockEvents).toHaveLength(1);
        expect(mockEvents[0].status).toBe("error");
        expect(mockEvents[0].errorCode).toBe("LLM_QUOTA_EXCEEDED");
    });

    test("tracks ML parse, match, fallback, and error without storing resume text", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce({
                ok: true,
                status: 200,
                json: async () => ({
                    parser_source: "ml_service",
                    ocr_attempted: false,
                    extracted_data: { word_count: 250, skills: ["Docker", "Kubernetes"] }
                })
            })
            .mockResolvedValueOnce({
                ok: false,
                status: 503,
                json: async () => ({})
            });

        await mlClient.parseResume({
            buffer: Buffer.from("%PDF-1.4 sample resume text"),
            mimeType: "application/pdf",
            originalFilename: "john-doe-private.pdf",
            meta: { feature: "resume_intelligence", userId: candidate._id }
        });
        await mlClient.matchResumeToJob({
            resumeText: "Confidential candidate history",
            jobText: "Job details",
            requiredSkills: ["Docker"],
            meta: { feature: "recruiter_ranking" }
        });

        delete process.env.ML_SERVICE_URL;
        await mlClient.matchResumeToJob({
            resumeText: "x",
            jobText: "y",
            meta: { feature: "recruiter_ranking" }
        });
        await flushAsync();

        expect(mockEvents).toHaveLength(3);
        expect(mockEvents[0].service).toBe("ml_service");
        expect(mockEvents[0].operation).toBe("resume_parse");
        expect(mockEvents[0].status).toBe("success");
        expect(mockEvents[0].metadata.skillsCount).toBe(2);
        expect(JSON.stringify(mockEvents[0])).not.toContain("john-doe-private");

        expect(mockEvents[1].operation).toBe("job_match");
        expect(mockEvents[1].status).toBe("error");
        expect(mockEvents[1].errorCode).toBe("service_unavailable");
        expect(JSON.stringify(mockEvents[1])).not.toContain("Confidential");

        expect(mockEvents[2].status).toBe("fallback");
        expect(mockEvents[2].errorCode).toBe("not_configured");
    });

    test("tracks storage upload, download, and delete events with sizes", async () => {
        const fakePdf = Buffer.from("%PDF-1.4\nhello world resume");
        const uploaded = await storageService.uploadResume(candidate, {
            originalname: "secret-resume.pdf",
            mimetype: "application/pdf",
            buffer: fakePdf
        });

        const dl = await storageService.getResumeDownload(candidate, uploaded._id);
        await new Promise((resolve) => {
            dl.stream.on("data", () => {});
            dl.stream.on("end", resolve);
            dl.stream.on("close", resolve);
            dl.stream.on("error", resolve);
        });
        await storageService.deleteResume(candidate, uploaded._id);
        await flushAsync();

        const storageEvents = mockEvents.filter((e) => e.service === "storage");
        expect(storageEvents).toHaveLength(3);
        expect(storageEvents.map((e) => e.operation)).toEqual(["file_upload", "file_download", "file_delete"]);
        expect(storageEvents[0].bytes).toBe(fakePdf.length);
        expect(storageEvents[0].metadata.fileCountDelta).toBe(1);
        expect(storageEvents[2].metadata.fileCountDelta).toBe(-1);
        expect(JSON.stringify(storageEvents)).not.toContain("secret-resume");
    });

    test("deduplicates idempotencyKey and scrubs sensitive metadata keys", async () => {
        await trackUsageEvent({ service: "gemini_api", operation: "test", idempotencyKey: "dup-key-1" });
        await trackUsageEvent({ service: "gemini_api", operation: "test", idempotencyKey: "dup-key-1" });
        expect(mockEvents).toHaveLength(1);

        const cleaned = sanitizeUsageMetadata({
            apiKey: "secret",
            accessToken: "jwt",
            email: "a@b.com",
            resumeText: "private",
            storageKey: "resumes/x.pdf",
            attemptsMade: 2,
            thoughtsTokens: 10
        });
        expect(cleaned).toEqual({ attemptsMade: 2, thoughtsTokens: 10 });
    });

    test("enforces Super Admin RBAC, filters, trends, empty states, and expense types", async () => {
        // Non-super-admin blocked
        for (const ep of ["/api/v1/super-admin/usage", "/api/v1/super-admin/usage/events"]) {
            const deny = await request(app).get(ep).set("Authorization", `Bearer ${candToken}`);
            expect(deny.status).toBe(403);
        }

        // Honest empty state
        const emptyRes = await request(app)
            .get("/api/v1/super-admin/usage")
            .set("Authorization", `Bearer ${superToken}`);
        expect(emptyRes.status).toBe(200);
        expect(emptyRes.body.data.summary.totalRequests).toBe(0);
        expect(emptyRes.body.data.trends).toEqual([]);
        expect(emptyRes.body.data.billingIntegrationStatus).toHaveLength(4);

        // Seed 2 events on different dates
        mockEvents.push(
            {
                _id: mockOid(),
                service: "gemini_api",
                feature: "ai_companion_career",
                operation: "chat_reply",
                units: 1,
                totalTokens: 120,
                inputTokens: 80,
                outputTokens: 40,
                durationMs: 900,
                status: "success",
                eventDate: "2026-12-28",
                periodMonth: "2026-12",
                createdAt: new Date("2026-12-28T10:00:00Z")
            },
            {
                _id: mockOid(),
                service: "ml_service",
                feature: "resume_intelligence",
                operation: "resume_parse",
                units: 1,
                durationMs: 420,
                status: "error",
                errorCode: "timeout",
                eventDate: "2026-12-29",
                periodMonth: "2026-12",
                createdAt: new Date("2026-12-29T10:00:00Z")
            }
        );

        const filtered = await request(app)
            .get("/api/v1/super-admin/usage?service=gemini_api&startDate=2026-12-28&endDate=2026-12-28&granularity=day")
            .set("Authorization", `Bearer ${superToken}`);
        expect(filtered.status).toBe(200);
        expect(filtered.body.data.summary.geminiRequests).toBe(1);
        expect(filtered.body.data.summary.geminiTotalTokens).toBe(120);
        expect(filtered.body.data.summary.mlRequests).toBe(0);
        expect(filtered.body.data.trends).toHaveLength(1);

        const eventsPage = await request(app)
            .get("/api/v1/super-admin/usage/events?service=ml_service&status=error")
            .set("Authorization", `Bearer ${superToken}`);
        expect(eventsPage.status).toBe(200);
        expect(eventsPage.body.data).toHaveLength(1);
        expect(eventsPage.body.data[0].errorCode).toBe("timeout");

        // Record actual expense with pricingSource and effective date
        const expRes = await request(app)
            .post("/api/v1/super-admin/expenses")
            .set("Authorization", `Bearer ${superToken}`)
            .send({
                title: "Vercel Pro Invoice",
                category: "hosting",
                amountInr: 1700,
                periodMonth: "2026-12",
                isEstimated: false,
                entrySource: "manual",
                pricingSource: "Vercel Invoice #INV-001",
                pricingEffectiveDate: "2026-12-01"
            });
        expect(expRes.status).toBe(201);
        expect(expRes.body.data.expense.isEstimated).toBe(false);
        expect(expRes.body.data.expense.pricingSource).toBe("Vercel Invoice #INV-001");
    });
});
