process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    topics: new Map()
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
    return Object.entries(query).every(([key, value]) => {
        if (value && typeof value === "object" && "$regex" in value) {
            const flags = value.$options || "";
            const regex = new RegExp(value.$regex, flags);
            return regex.test(String(doc[key] || ""));
        }
        return mockSame(doc[key], value);
    });
}

function mockWrap(raw, hidden = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const h of hidden) delete obj[h];

    obj.save = async function save() {
        const updated = {
            ...raw,
            ...this,
            updatedAt: new Date()
        };
        delete updated.save;
        delete updated.toJSON;
        delete updated.toObject;
        mockStore.topics.set(String(updated._id), updated);
        this.updatedAt = updated.updatedAt;
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.toObject;
        for (const h of hidden) delete copy[h];
        return copy;
    };

    return obj;
}

function mockMakeQuery(map, single, query, hidden = []) {
    let sortObj = null;
    let limitN = null;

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
        if (limitN != null) rows = rows.slice(0, limitN);
        if (single) return rows[0] ? mockWrap(rows[0], hidden) : null;
        return rows.map((r) => mockWrap(r, hidden));
    };

    const q = {
        select() { return q; },
        sort(s) { sortObj = s; return q; },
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

jest.mock("../src/models/StudyPlanner", () => ({
    ...jest.requireActual("../src/models/StudyPlanner"),
    StudyPlanner: {
        create: async (data) => {
            const now = new Date();
            const doc = {
                _id: mockNewOid(),
                notes: "",
                revisionDate: null,
                lastRevisedAt: null,
                completedAt: null,
                ...data,
                createdAt: now,
                updatedAt: now
            };
            mockStore.topics.set(String(doc._id), doc);
            return mockWrap(doc);
        },
        find: (q) => mockMakeQuery(mockStore.topics, false, q),
        findOne: (q) => mockMakeQuery(mockStore.topics, true, q),
        findOneAndDelete: async (q) => {
            const hit = Array.from(mockStore.topics.values()).find((d) => mockMatch(d, q));
            if (!hit) return null;
            mockStore.topics.delete(String(hit._id));
            return mockWrap(hit);
        }
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { computeStatsFromRecords } = require("../src/services/studyPlanner.service");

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

describe("TalentIQ Persistent Study Planner API", () => {
    const originalFetch = global.fetch;

    let candA;
    let candB;
    let recruiter;
    let tokenA;
    let tokenB;
    let tokenRec;

    beforeEach(() => {
        mockStore.orgs.clear();
        mockStore.users.clear();
        mockStore.topics.clear();

        // Ensure Study Planner NEVER calls external LLM / Gemini APIs
        global.fetch = jest.fn(() => {
            throw new Error("External network call should not be made by Study Planner");
        });

        const org = { _id: mockNewOid(), name: "Acme", slug: "acme", status: "active" };
        mockStore.orgs.set(String(org._id), org);

        candA = makeUser("candidate", "alice@example.com", "Alice Student");
        candB = makeUser("candidate", "bob@example.com", "Bob Student");
        recruiter = makeUser("recruiter", "rec@acme.com", "Rec User", org._id);

        tokenA = signAccessToken(candA);
        tokenB = signAccessToken(candB);
        tokenRec = signAccessToken(recruiter);
    });

    afterEach(() => {
        global.fetch = originalFetch;
    });

    test("enforces authentication (401) and candidate-only RBAC (403)", async () => {
        const unauth = await request(app).get("/api/v1/study-planner/topics");
        expect(unauth.status).toBe(401);

        const recRes = await request(app)
            .get("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenRec}`);
        expect(recRes.status).toBe(403);
    });

    test("supports full CRUD lifecycle with status transitions, revision dates, completion timestamps, and no LLM calls", async () => {
        // Create
        const createRes = await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                subject: "Operating Systems",
                topic: "Deadlock Prevention",
                status: "not_started",
                revisionDate: "2026-12-20",
                notes: "Focus on Coffman conditions"
            });

        expect(createRes.status).toBe(201);
        const created = createRes.body.data.item;
        expect(created.subject).toBe("Operating Systems");
        expect(created.topic).toBe("Deadlock Prevention");
        expect(created.status).toBe("not_started");
        expect(created.completedAt).toBeNull();
        expect(created.revisionDate).toContain("2026-12-20");
        expect(createRes.body.data.stats).toMatchObject({
            total: 1,
            notStarted: 1,
            revising: 0,
            completed: 0,
            completionPercentage: 0,
            dueForRevision: 1
        });

        // Read (persists across fresh GET requests)
        const listRes = await request(app)
            .get("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`);
        expect(listRes.status).toBe(200);
        expect(listRes.body.data.items).toHaveLength(1);
        expect(listRes.body.data.items[0]._id).toBe(created._id);

        // Update -> revising
        const revRes = await request(app)
            .patch(`/api/v1/study-planner/topics/${created._id}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "revising" });
        expect(revRes.status).toBe(200);
        expect(revRes.body.data.item.status).toBe("revising");
        expect(revRes.body.data.item.lastRevisedAt).toBeTruthy();
        expect(revRes.body.data.item.completedAt).toBeNull();
        expect(revRes.body.data.stats).toMatchObject({
            total: 1,
            notStarted: 0,
            revising: 1,
            completed: 0,
            completionPercentage: 0
        });

        // Update -> completed (sets completedAt)
        const doneRes = await request(app)
            .patch(`/api/v1/study-planner/topics/${created._id}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "completed" });
        expect(doneRes.status).toBe(200);
        expect(doneRes.body.data.item.status).toBe("completed");
        const firstCompletedAt = doneRes.body.data.item.completedAt;
        expect(firstCompletedAt).toBeTruthy();
        expect(doneRes.body.data.stats).toMatchObject({
            total: 1,
            notStarted: 0,
            revising: 0,
            completed: 1,
            completionPercentage: 100,
            dueForRevision: 0
        });

        // Updating another field while already completed preserves original completedAt
        const noteRes = await request(app)
            .patch(`/api/v1/study-planner/topics/${created._id}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ notes: "Revised with banker's algorithm", revisionDate: null });
        expect(noteRes.status).toBe(200);
        expect(noteRes.body.data.item.completedAt).toBe(firstCompletedAt);
        expect(noteRes.body.data.item.revisionDate).toBeNull();

        // Reverting to not_started clears completedAt
        const revertRes = await request(app)
            .patch(`/api/v1/study-planner/topics/${created._id}`)
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "not_started" });
        expect(revertRes.status).toBe(200);
        expect(revertRes.body.data.item.completedAt).toBeNull();

        // Delete
        const delRes = await request(app)
            .delete(`/api/v1/study-planner/topics/${created._id}`)
            .set("Authorization", `Bearer ${tokenA}`);
        expect(delRes.status).toBe(200);
        expect(delRes.body.data.deletedId).toBe(created._id);
        expect(delRes.body.data.stats).toMatchObject({
            total: 0,
            notStarted: 0,
            revising: 0,
            completed: 0,
            completionPercentage: 0,
            dueForRevision: 0
        });

        expect(global.fetch).not.toHaveBeenCalled();
    });

    test("isolates study planner records per candidate (cannot read, update, or delete another candidate's topics)", async () => {
        const aCreate = await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ subject: "DBMS", topic: "BCNF Normalization", status: "completed" });
        const topicAId = aCreate.body.data.item._id;

        const bList = await request(app)
            .get("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenB}`);
        expect(bList.status).toBe(200);
        expect(bList.body.data.items).toHaveLength(0);
        expect(bList.body.data.stats.total).toBe(0);

        const bPatch = await request(app)
            .patch(`/api/v1/study-planner/topics/${topicAId}`)
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ status: "not_started" });
        expect(bPatch.status).toBe(404);

        const bDelete = await request(app)
            .delete(`/api/v1/study-planner/topics/${topicAId}`)
            .set("Authorization", `Bearer ${tokenB}`);
        expect(bDelete.status).toBe(404);

        // Candidate A's record remains untouched
        const aList = await request(app)
            .get("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`);
        expect(aList.body.data.items).toHaveLength(1);
        expect(aList.body.data.items[0].status).toBe("completed");
    });

    test("calculates progress statistics accurately across multiple subjects and filtered queries", async () => {
        await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ subject: "DBMS", topic: "ACID Properties", status: "completed" });
        await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ subject: "DBMS", topic: "Indexing (B+ Trees)", status: "revising" });
        await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                subject: "Computer Networks",
                topic: "TCP Congestion Control",
                status: "not_started",
                revisionDate: "2020-01-01"
            });

        // Filtered query returns only matching subject items, but stats reflect ALL saved records
        const filtered = await request(app)
            .get("/api/v1/study-planner/topics?subject=DBMS")
            .set("Authorization", `Bearer ${tokenA}`);
        expect(filtered.status).toBe(200);
        expect(filtered.body.data.items).toHaveLength(2);
        expect(filtered.body.data.stats).toEqual({
            total: 3,
            notStarted: 1,
            revising: 1,
            completed: 1,
            completionPercentage: 33,
            dueForRevision: 1
        });

        // Unit check on pure stats helper with zero records
        expect(computeStatsFromRecords([])).toEqual({
            total: 0,
            notStarted: 0,
            revising: 0,
            completed: 0,
            completionPercentage: 0,
            dueForRevision: 0
        });
    });

    test("rejects invalid payloads, unknown fields (e.g. client userId), invalid dates, and bad IDs", async () => {
        const spoofUser = await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                subject: "DSA",
                topic: "Graphs",
                userId: String(candB._id)
            });
        expect(spoofUser.status).toBe(400);

        const badStatus = await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ subject: "DSA", topic: "Graphs", status: "mastered" });
        expect(badStatus.status).toBe(400);

        const badDate = await request(app)
            .post("/api/v1/study-planner/topics")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ subject: "DSA", topic: "Graphs", revisionDate: "not-a-date" });
        expect(badDate.status).toBe(400);

        const badId = await request(app)
            .patch("/api/v1/study-planner/topics/invalid-id")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ status: "revising" });
        expect(badId.status).toBe(400);
    });
});
