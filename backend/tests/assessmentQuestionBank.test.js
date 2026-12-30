process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.LLM_PROVIDER = "gemini";
process.env.LLM_API_KEY = "AIza-fake-test-key";
process.env.LLM_MODEL = "gemini-3.1-flash-lite";

const mockMongoose = require("mongoose");
const mockStore = {
    users: new Map(),
    questions: new Map(),
    assessments: new Map(),
    auditLogs: new Map(),
    usageEvents: new Map()
};

function mockOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockMatches(doc, query = {}) {
    return Object.entries(query || {}).every(([k, cond]) => {
        if (k === "$or") return cond.some((sub) => mockMatches(doc, sub));
        const val = doc[k];
        if (cond instanceof RegExp) return cond.test(String(val ?? ""));
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$in" in cond) return cond.$in.map(String).includes(String(val));
            if ("$ne" in cond) return String(val) !== String(cond.$ne);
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

function mockQuery(map, single, query) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    const exec = async () => {
        let rows = [...map.values()].filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        if (single) return rows[0] ? mockWrap(map, rows[0]) : null;
        return rows.map((r) => mockWrap(map, r));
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

function mockMakeModel(map, defaults = {}) {
    return {
        find: (q = {}) => mockQuery(map, false, q),
        findOne: (q = {}) => mockQuery(map, true, q),
        findById: (id) => mockQuery(map, true, { _id: id }),
        countDocuments: async (q = {}) => [...map.values()].filter((d) => mockMatches(d, q)).length,
        create: async (data) => {
            const doc = { _id: mockOid(), createdAt: new Date(), updatedAt: new Date(), ...defaults, ...data };
            map.set(String(doc._id), doc);
            return mockWrap(map, doc);
        }
    };
}

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: mockMakeModel(mockStore.users, { status: "active", tokenVersion: 0 })
}));
jest.mock("../src/models/AssessmentQuestion", () => ({
    AssessmentQuestion: mockMakeModel(mockStore.questions, { status: "pending_review", source: "manual", usageCount: 0 })
}));
jest.mock("../src/models/Assessment", () => ({
    Assessment: mockMakeModel(mockStore.assessments, { status: "draft", questionIds: [] })
}));
jest.mock("../src/models/AuditLog", () => ({
    AuditLog: mockMakeModel(mockStore.auditLogs, { severity: "info", result: "success" })
}));
jest.mock("../src/models/UsageEvent", () => ({
    UsageEvent: mockMakeModel(mockStore.usageEvents, { units: 1, status: "success" })
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");

describe("Assessment Phase 2: AI Question Generation & Mandatory Review Bank", () => {
    const origFetch = global.fetch;
    let superAdmin;
    let candidate;
    let superToken;
    let candToken;

    beforeEach(() => {
        for (const m of Object.values(mockStore)) m.clear();
        superAdmin = { _id: mockOid(), fullName: "Owner", email: "owner@tiq.test", role: "super_admin", organizationId: null, status: "active", tokenVersion: 0 };
        candidate = { _id: mockOid(), fullName: "Cand", email: "cand@tiq.test", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };
        mockStore.users.set(String(superAdmin._id), superAdmin);
        mockStore.users.set(String(candidate._id), candidate);
        superToken = signAccessToken(superAdmin);
        candToken = signAccessToken(candidate);
    });

    afterEach(() => {
        global.fetch = origFetch;
    });

    test("blocks non-super-admin from all question bank endpoints (403)", async () => {
        const res1 = await request(app).get("/api/v1/super-admin/assessments/questions").set("Authorization", `Bearer ${candToken}`);
        const res2 = await request(app)
            .post("/api/v1/super-admin/assessments/questions/generate")
            .set("Authorization", `Bearer ${candToken}`)
            .send({ subject: "docker", topic: "Images", difficulty: "beginner", count: 2 });
        expect(res1.status).toBe(403);
        expect(res2.status).toBe(403);
    });

    test("generates AI questions via Gemini, deduplicates, logs UsageEvent, and forces pending_review", async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [{
                    content: {
                        parts: [{
                            text: JSON.stringify({
                                questions: [
                                    {
                                        questionText: "Which Dockerfile instruction defines the base image?",
                                        options: ["FROM", "RUN", "CMD", "COPY"],
                                        correctOptionIndex: 0,
                                        explanation: "FROM initializes a new build stage and sets the base image.",
                                        topic: "Dockerfile",
                                        estimatedSeconds: 45
                                    },
                                    {
                                        questionText: "Which Dockerfile instruction defines the base image?",
                                        options: ["FROM", "RUN", "CMD", "COPY"],
                                        correctOptionIndex: 0,
                                        explanation: "Duplicate should be skipped automatically.",
                                        topic: "Dockerfile",
                                        estimatedSeconds: 45
                                    },
                                    {
                                        questionText: "Which command removes all stopped containers?",
                                        options: ["docker container prune", "docker rmi", "docker stop", "docker ps"],
                                        correctOptionIndex: 0,
                                        explanation: "docker container prune deletes stopped containers.",
                                        topic: "Cleanup",
                                        estimatedSeconds: 60
                                    }
                                ]
                            })
                        }]
                    }
                }],
                usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 180, totalTokenCount: 280 }
            })
        });

        const res = await request(app)
            .post("/api/v1/super-admin/assessments/questions/generate")
            .set("Authorization", `Bearer ${superToken}`)
            .send({ subject: "docker", topic: "Dockerfile", difficulty: "beginner", count: 3 });

        expect(res.status).toBe(201);
        expect(res.body.data.createdCount).toBe(2);
        expect(res.body.data.duplicatesSkipped).toBe(1);
        expect(res.body.data.status).toBe("pending_review");
        expect(res.body.data.reviewRequired).toBe(true);
        for (const q of res.body.data.created) {
            expect(q.status).toBe("pending_review");
            expect(q.source).toBe("ai_gemini");
        }

        // Cannot bypass mandatory review by passing status="approved" to generator
        const bypass = await request(app)
            .post("/api/v1/super-admin/assessments/questions/generate")
            .set("Authorization", `Bearer ${superToken}`)
            .send({ subject: "docker", topic: "Dockerfile", difficulty: "beginner", count: 1, status: "approved" });
        expect(bypass.status).toBe(400);
    });

    test("retries invalid AI JSON once and rejects safely without corrupting question bank", async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [{ content: { parts: [{ text: "NOT VALID JSON AT ALL" }] } }]
            })
        });

        const res = await request(app)
            .post("/api/v1/super-admin/assessments/questions/generate")
            .set("Authorization", `Bearer ${superToken}`)
            .send({ subject: "python", topic: "Lists", difficulty: "beginner", count: 2 });

        expect(res.status).toBe(502);
        expect(res.body.error.code).toBe("AI_QUESTION_VALIDATION_FAILED");
        expect(global.fetch).toHaveBeenCalledTimes(2);
        expect(mockStore.questions.size).toBe(0);
    });

    test("strictly blocks publishing assessments containing unapproved questions", async () => {
        const ids = [];
        for (let i = 0; i < 5; i += 1) {
            const q = await request(app)
                .post("/api/v1/super-admin/assessments/questions")
                .set("Authorization", `Bearer ${superToken}`)
                .send({
                    subject: "linux",
                    topic: "CLI",
                    difficulty: "beginner",
                    questionText: `Which Linux command performs task number ${i} safely?`,
                    options: [`cmd_${i}_a`, `cmd_${i}_b`, `cmd_${i}_c`, `cmd_${i}_d`],
                    correctOptionIndex: 0,
                    explanation: "Explanation for valid MCQ.",
                    status: i < 4 ? "approved" : "pending_review"
                });
            expect(q.status).toBe(201);
            ids.push(q.body.data.question._id);
        }

        // Publishing with 1 pending_review question MUST FAIL
        const blocked = await request(app)
            .post("/api/v1/super-admin/assessments")
            .set("Authorization", `Bearer ${superToken}`)
            .send({
                title: "Linux Essentials Test",
                subject: "linux",
                difficulty: "beginner",
                durationSeconds: 900,
                totalQuestions: 5,
                questionIds: ids,
                status: "published"
            });
        expect(blocked.status).toBe(400);
        expect(blocked.body.error.code).toBe("UNAPPROVED_QUESTIONS");

        // Approve the 5th question -> publishing succeeds!
        const approve = await request(app)
            .patch(`/api/v1/super-admin/assessments/questions/${ids[4]}`)
            .set("Authorization", `Bearer ${superToken}`)
            .send({ status: "approved" });
        expect(approve.status).toBe(200);

        const published = await request(app)
            .post("/api/v1/super-admin/assessments")
            .set("Authorization", `Bearer ${superToken}`)
            .send({
                title: "Linux Essentials Test",
                subject: "linux",
                difficulty: "beginner",
                durationSeconds: 900,
                totalQuestions: 5,
                questionIds: ids,
                status: "published"
            });
        expect(published.status).toBe(201);
        expect(published.body.data.assessment.status).toBe("published");
    });
});
