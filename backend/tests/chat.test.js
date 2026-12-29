process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    conversations: new Map(),
    analyses: new Map(),
    roadmaps: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSame(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    return String(a) === String(b);
}

function mockMatch(doc, query = {}) {
    return Object.entries(query).every(([k, v]) => mockSame(doc[k], v));
}

function mockWrap(map, raw, hidden = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const h of hidden) delete obj[h];

    if (Array.isArray(obj.messages)) {
        obj.messages = obj.messages.map((m) => ({ _id: m._id || mockNewOid(), ...m }));
    }

    obj.save = async function save() {
        const nextMessages = (this.messages || []).map((m) => ({
            _id: m._id || mockNewOid(),
            role: m.role,
            content: m.content,
            createdAt: m.createdAt || new Date()
        }));
        const updated = {
            ...raw,
            ...this,
            messages: nextMessages,
            updatedAt: new Date()
        };
        delete updated.save;
        delete updated.toJSON;
        delete updated.lean;
        map.set(String(updated._id), updated);
        this.messages = nextMessages;
        this.title = updated.title;
        this.messageCount = updated.messageCount;
        this.lastMessageAt = updated.lastMessageAt;
        this.updatedAt = updated.updatedAt;
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.lean;
        for (const h of hidden) delete copy[h];
        return copy;
    };
    return obj;
}

function mockMakeQuery(map, single, query, hidden = []) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    let omitMessages = false;

    const execute = async () => {
        let rows = Array.from(map.values()).filter((d) => mockMatch(d, query));
        if (sortObj) {
            const [[field, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => {
                const av = new Date(a[field] || 0).getTime();
                const bv = new Date(b[field] || 0).getTime();
                return dir < 0 ? bv - av : av - bv;
            });
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        const dropFields = omitMessages ? [...hidden, "messages"] : hidden;
        if (single) return rows[0] ? mockWrap(map, rows[0], dropFields) : null;
        return rows.map((r) => mockWrap(map, r, dropFields));
    };

    const q = {
        select(str) {
            if (String(str || "").includes("-messages")) omitMessages = true;
            return q;
        },
        sort(s) { sortObj = s; return q; },
        skip(n) { skipN = n; return q; },
        limit(n) { limitN = n; return q; },
        lean: () => execute(),
        then: (res, rej) => execute().then(res, rej)
    };
    return q;
}

jest.mock("../src/models/User", () => ({
    User: {
        findById: (id) => mockMakeQuery(mockStore.users, true, { _id: id }, ["passwordHash"])
    }
}));

jest.mock("../src/models/Organization", () => ({
    Organization: {
        findById: (id) => mockMakeQuery(mockStore.orgs, true, { _id: id })
    }
}));

jest.mock("../src/models/ChatConversation", () => ({
    ...jest.requireActual("../src/models/ChatConversation"),
    ChatConversation: {
        create: async (data) => {
            const doc = {
                _id: mockNewOid(),
                ...data,
                messages: (data.messages || []).map((m) => ({ _id: mockNewOid(), ...m })),
                createdAt: new Date(),
                updatedAt: new Date()
            };
            mockStore.conversations.set(String(doc._id), doc);
            return mockWrap(mockStore.conversations, doc);
        },
        find: (q) => mockMakeQuery(mockStore.conversations, false, q),
        findById: (id) => mockMakeQuery(mockStore.conversations, true, { _id: id }),
        countDocuments: async (q) => Array.from(mockStore.conversations.values()).filter((d) => mockMatch(d, q)).length,
        deleteOne: async (q) => {
            const hit = Array.from(mockStore.conversations.values()).find((d) => mockMatch(d, q));
            if (hit) mockStore.conversations.delete(String(hit._id));
            return { deletedCount: hit ? 1 : 0 };
        }
    }
}));

jest.mock("../src/models/ResumeAnalysis", () => ({
    ResumeAnalysis: {
        findOne: (q) => mockMakeQuery(mockStore.analyses, true, q)
    }
}));

jest.mock("../src/models/LearningRoadmap", () => ({
    ...jest.requireActual("../src/models/LearningRoadmap"),
    LearningRoadmap: {
        findOne: (q) => mockMakeQuery(mockStore.roadmaps, true, q)
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");

function makeUser(role, email, fullName, orgId = null) {
    const user = {
        _id: mockNewOid(),
        role,
        email,
        fullName,
        organizationId: orgId,
        status: "active",
        tokenVersion: 0,
        passwordHash: "hashed-secret"
    };
    mockStore.users.set(String(user._id), user);
    return user;
}

function makeGeminiOk(text, includeThought = false) {
    const parts = includeThought
        ? [{ thought: true, text: "internal reasoning" }, { text }]
        : [{ text }];
    return {
        ok: true,
        status: 200,
        json: async () => ({
            candidates: [{ content: { parts }, finishReason: "STOP" }]
        })
    };
}

describe("TalentIQ AI Companion API (Gemini mocked)", () => {
    const originalFetch = global.fetch;
    const savedEnv = {};
    const ENV_KEYS = [
        "LLM_PROVIDER",
        "LLM_API_KEY",
        "LLM_MODEL",
        "LLM_BASE_URL",
        "LLM_TIMEOUT_MS",
        "LLM_THINKING_LEVEL"
    ];

    let candA;
    let candB;
    let rec;
    let tokenA;
    let tokenB;
    let tokenRec;

    beforeEach(() => {
        for (const k of ENV_KEYS) savedEnv[k] = process.env[k];

        process.env.LLM_PROVIDER = "gemini";
        process.env.LLM_API_KEY = "test-gemini-secret-key-never-expose";
        process.env.LLM_MODEL = "gemini-4-hydrogen";
        delete process.env.LLM_BASE_URL;
        process.env.LLM_TIMEOUT_MS = "15000";
        process.env.LLM_THINKING_LEVEL = "LOW";

        mockStore.orgs.clear();
        mockStore.users.clear();
        mockStore.conversations.clear();
        mockStore.analyses.clear();
        mockStore.roadmaps.clear();

        const org = { _id: mockNewOid(), name: "Acme", slug: "acme", status: "active" };
        mockStore.orgs.set(String(org._id), org);

        candA = makeUser("candidate", "alice@example.com", "Alice Student");
        candB = makeUser("candidate", "bob@example.com", "Bob Student");
        rec = makeUser("recruiter", "rec@acme.com", "Rec User", org._id);

        tokenA = signAccessToken(candA);
        tokenB = signAccessToken(candB);
        tokenRec = signAccessToken(rec);

        mockStore.analyses.set("a1", {
            _id: mockNewOid(),
            userId: candA._id,
            processingStatus: "completed",
            parserSource: "ml_service",
            extractedData: { skills: ["Docker", "Linux", "AWS"], wordCount: 520 },
            targetRole: { title: "DevOps Engineer" },
            skillGapAnalysis: {
                matchScore: 75,
                requiredCoverage: { matched: 5, total: 7, percentage: 71 },
                preferredCoverage: { matched: 4, total: 8, percentage: 50 },
                missingRequiredSkills: [{ skill: "CI/CD" }],
                missingPreferredSkills: [{ skill: "Ansible" }]
            },
            lexicalAnalysis: {
                lexicalSimilarity: 0.3125,
                matcherSource: "ml_service_tfidf"
            },
            createdAt: new Date()
        });

        mockStore.roadmaps.set("r1", {
            _id: mockNewOid(),
            userId: candA._id,
            targetRoleTitle: "DevOps Engineer",
            items: [
                { skill: "CI/CD", priority: "high", status: "learning" },
                { skill: "Ansible", priority: "medium", status: "not_started" }
            ],
            createdAt: new Date()
        });
    });

    afterEach(() => {
        global.fetch = originalFetch;
        for (const k of ENV_KEYS) {
            if (savedEnv[k] === undefined) delete process.env[k];
            else process.env[k] = savedEnv[k];
        }
    });

    test("enforces authentication (401) and candidate-only RBAC (403)", async () => {
        const unauth = await request(app).get("/api/v1/chat/conversations");
        expect(unauth.status).toBe(401);

        const recRes = await request(app)
            .get("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenRec}`);
        expect(recRes.status).toBe(403);
    });

    test("Career Mode injects only authenticated candidate's own context, uses x-goog-api-key header, strips thought parts, and never exposes API key", async () => {
        const fetchMock = jest.fn().mockResolvedValue(
            makeGeminiOk("Focus on CI/CD pipelines and hands-on Ansible playbooks.", true)
        );
        global.fetch = fetchMock;

        const createRes = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ mode: "career" });
        expect(createRes.status).toBe(201);
        const convId = createRes.body.data.conversation._id;

        const sendRes = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Review my DevOps roadmap" });

        expect(sendRes.status).toBe(200);
        expect(sendRes.body.data.provider).toBe("gemini");
        expect(sendRes.body.data.model).toBe("gemini-4-hydrogen");
        expect(sendRes.body.data.assistantMessage.content).toBe(
            "Focus on CI/CD pipelines and hands-on Ansible playbooks."
        );
        expect(sendRes.body.data.assistantMessage.content).not.toContain("internal reasoning");
        expect(JSON.stringify(sendRes.body)).not.toContain("test-gemini-secret-key-never-expose");

        // Verify official Gemini REST endpoint & header auth (key NOT in URL)
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent"
        );
        expect(url).not.toContain("test-gemini-secret-key-never-expose");
        expect(options.headers["x-goog-api-key"]).toBe("test-gemini-secret-key-never-expose");

        const sentPayload = JSON.parse(options.body);
        expect(sentPayload.generationConfig.temperature).toBeUndefined();
        expect(sentPayload.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "LOW" });
        const sysText = sentPayload.system_instruction.parts[0].text;
        expect(sysText).toContain("Career Assistant");
        expect(sysText).toContain("DevOps Engineer");
        expect(sysText).toContain("Ansible");
        expect(sysText).toContain("CI/CD");
    });

    test("Study Mode works without any resume and uses separate Study system instruction", async () => {
        const fetchMock = jest.fn().mockResolvedValue(
            makeGeminiOk("Definition: A process is a program in execution.")
        );
        global.fetch = fetchMock;

        // Candidate B has NO resume analysis or roadmap in DB
        const createRes = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ mode: "study" });
        const convId = createRes.body.data.conversation._id;

        const sendRes = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ content: "Explain process vs thread in OS" });

        expect(sendRes.status).toBe(200);
        const sentPayload = JSON.parse(fetchMock.mock.calls[0][1].body);
        const sysText = sentPayload.system_instruction.parts[0].text;
        expect(sysText).toContain("Study Assistant");
        expect(sysText).not.toContain("</verified_talentiq_context>");
        expect(sysText).not.toContain("Skills detected in resume");
        expect(sysText).not.toContain("Ansible");
    });

    test("enforces cross-user conversation ownership, pagination, regeneration, and delete", async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(makeGeminiOk("First reply"))
            .mockResolvedValueOnce(makeGeminiOk("Regenerated reply"));

        const cRes = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ mode: "career" });
        const convId = cRes.body.data.conversation._id;

        await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "How to prepare for AWS interviews?" });

        // Candidate B cannot read, send, regenerate, or delete Candidate A's conversation
        expect(
            (await request(app).get(`/api/v1/chat/conversations/${convId}`).set("Authorization", `Bearer ${tokenB}`)).status
        ).toBe(404);
        expect(
            (await request(app).post(`/api/v1/chat/conversations/${convId}/messages`).set("Authorization", `Bearer ${tokenB}`).send({ content: "Hi" })).status
        ).toBe(404);
        expect(
            (await request(app).post(`/api/v1/chat/conversations/${convId}/regenerate`).set("Authorization", `Bearer ${tokenB}`)).status
        ).toBe(404);
        expect(
            (await request(app).delete(`/api/v1/chat/conversations/${convId}`).set("Authorization", `Bearer ${tokenB}`)).status
        ).toBe(404);

        // Candidate A regenerates last assistant response
        const regenRes = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/regenerate`)
            .set("Authorization", `Bearer ${tokenA}`);
        expect(regenRes.status).toBe(200);
        expect(regenRes.body.data.assistantMessage.content).toBe("Regenerated reply");
        expect(regenRes.body.data.conversation.messages).toHaveLength(2);

        // Paginated listing excludes messages array
        const listRes = await request(app)
            .get("/api/v1/chat/conversations?page=1&limit=10&mode=career")
            .set("Authorization", `Bearer ${tokenA}`);
        expect(listRes.status).toBe(200);
        expect(listRes.body.data).toHaveLength(1);
        expect(listRes.body.data[0].messages).toBeUndefined();
        expect(listRes.body.meta.total).toBe(1);

        // Delete succeeds
        const delRes = await request(app)
            .delete(`/api/v1/chat/conversations/${convId}`)
            .set("Authorization", `Bearer ${tokenA}`);
        expect(delRes.status).toBe(200);
    });

    test("validates input strictly via Zod 4", async () => {
        const badMode = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ mode: "admin_hack" });
        expect(badMode.status).toBe(400);

        const cRes = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ mode: "study" });
        const convId = cRes.body.data.conversation._id;

        const emptyMsg = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "   " });
        expect(emptyMsg.status).toBe(400);

        const tooLong = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "a".repeat(2001) });
        expect(tooLong.status).toBe(400);
    });

    test("handles missing env, quota 429, invalid key 403, unavailable model 404 (no substitution), and timeout 504", async () => {
        const cRes = await request(app)
            .post("/api/v1/chat/conversations")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ mode: "study" });
        const convId = cRes.body.data.conversation._id;

        // Missing API key -> 503
        delete process.env.LLM_API_KEY;
        const noKey = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(noKey.status).toBe(503);

        // Missing model -> 503 (never silently substituted)
        process.env.LLM_API_KEY = "test-gemini-secret-key-never-expose";
        delete process.env.LLM_MODEL;
        const noModel = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(noModel.status).toBe(503);
        expect(noModel.body.error.code).toBe("LLM_MODEL_NOT_CONFIGURED");

        // Quota exceeded -> 429
        process.env.LLM_MODEL = "gemini-4-hydrogen";
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 429,
            json: async () => ({ error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" } })
        });
        const quota = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(quota.status).toBe(429);
        expect(quota.body.error.code).toBe("LLM_QUOTA_EXCEEDED");

        // Invalid key -> 502 without leaking key
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 403,
            json: async () => ({
                error: { status: "PERMISSION_DENIED", message: "Bad key test-gemini-secret-key-never-expose" }
            })
        });
        const badKey = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(badKey.status).toBe(502);
        expect(JSON.stringify(badKey.body)).not.toContain("test-gemini-secret-key-never-expose");

        // Unavailable model -> 502 without substituting another model
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 404,
            json: async () => ({ error: { status: "NOT_FOUND", message: "Model not found" } })
        });
        const badModel = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(badModel.status).toBe(502);
        expect(badModel.body.error.code).toBe("LLM_MODEL_UNAVAILABLE");

        // Provider high-demand / unavailable -> retries transiently then returns 503 LLM_OVERLOADED
        process.env.LLM_TIMEOUT_MS = "10000";
        const overloadMock = jest.fn().mockResolvedValue({
            ok: false,
            status: 503,
            json: async () => ({
                error: { status: "UNAVAILABLE", message: "High demand spike" }
            })
        });
        global.fetch = overloadMock;
        const overloaded = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(overloaded.status).toBe(503);
        expect(overloaded.body.error.code).toBe("LLM_OVERLOADED");
        expect(overloadMock).toHaveBeenCalledTimes(3); // 1 initial + 2 backoff retries

        // Transient 503 followed by 200 succeeds without duplicating user messages in DB
        const recoverMock = jest
            .fn()
            .mockResolvedValueOnce({
                ok: false,
                status: 503,
                json: async () => ({ error: { status: "UNAVAILABLE", message: "Brief spike" } })
            })
            .mockResolvedValueOnce(makeGeminiOk("Recovered after retry."));
        global.fetch = recoverMock;
        const recovered = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Recover test" });
        expect(recovered.status).toBe(200);
        expect(recovered.body.data.assistantMessage.content).toBe("Recovered after retry.");
        expect(recoverMock).toHaveBeenCalledTimes(2);
        expect(recovered.body.data.conversation.messages).toHaveLength(2);

        // Reset messages for remaining error check
        const convObj = Array.from(mockStore.conversations.values()).find((c) => String(c._id) === String(convId));
        convObj.messages = [];
        convObj.messageCount = 0;

        // Timeout -> 504
        const abortErr = new Error("aborted");
        abortErr.name = "AbortError";
        global.fetch = jest.fn().mockRejectedValue(abortErr);
        const timeoutRes = await request(app)
            .post(`/api/v1/chat/conversations/${convId}/messages`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ content: "Hello" });
        expect(timeoutRes.status).toBe(504);
        expect(timeoutRes.body.error.code).toBe("LLM_TIMEOUT");

        // Failed provider calls must NOT leave orphaned user messages in DB
        const convAfterErrors = await request(app)
            .get(`/api/v1/chat/conversations/${convId}`)
            .set("Authorization", `Bearer ${tokenA}`);
        expect(convAfterErrors.body.data.conversation.messages).toHaveLength(0);
    });

    test("regression: clamps timeout, skips doomed 503 retries, propagates AbortSignal, and avoids hardcoded model thinking config", async () => {
        const llmProvider = require("../src/services/llmProvider.service");

        // 1. Timeout is clamped to 50s so backend finishes well before frontend 70s timeout
        process.env.LLM_TIMEOUT_MS = "90000";
        expect(llmProvider.getLlmConfig().timeoutMs).toBe(50000);

        // 2. thinkingLevel comes strictly from LLM_THINKING_LEVEL (no hardcoded model name)
        delete process.env.LLM_THINKING_LEVEL;
        expect(llmProvider.getLlmConfig().thinkingLevel).toBe("");
        process.env.LLM_THINKING_LEVEL = "LOW";
        expect(llmProvider.getLlmConfig().thinkingLevel).toBe("LOW");

        // 3. Low deadline budget skips doomed 503 retries (single attempt instead of 3)
        process.env.LLM_TIMEOUT_MS = "3000";
        const shortOverload = jest.fn().mockResolvedValue({
            ok: false,
            status: 503,
            json: async () => ({ error: { status: "UNAVAILABLE", message: "Busy" } })
        });
        global.fetch = shortOverload;
        await expect(
            llmProvider.generateReply({
                systemInstruction: "Career Assistant",
                messages: [{ role: "user", content: "AWS path" }]
            })
        ).rejects.toMatchObject({ statusCode: 503, code: "LLM_OVERLOADED" });
        expect(shortOverload).toHaveBeenCalledTimes(1);

        // 4. Pre-aborted or mid-flight AbortSignal cancels cleanly with 499 CLIENT_CANCELLED and zero retries
        process.env.LLM_TIMEOUT_MS = "15000";
        const ac = new AbortController();
        const cancelFetch = jest.fn((_url, opts) => {
            return new Promise((_resolve, reject) => {
                opts.signal.addEventListener("abort", () => {
                    const err = new Error("aborted");
                    err.name = "AbortError";
                    reject(err);
                });
                ac.abort();
            });
        });
        global.fetch = cancelFetch;
        await expect(
            llmProvider.generateReply({
                systemInstruction: "Career Assistant",
                messages: [{ role: "user", content: "Cancel me" }],
                signal: ac.signal
            })
        ).rejects.toMatchObject({ statusCode: 499, code: "CLIENT_CANCELLED" });
        expect(cancelFetch).toHaveBeenCalledTimes(1);
    });
});
