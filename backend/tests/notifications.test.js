process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    jobs: new Map(),
    applications: new Map(),
    resumes: new Map(),
    notifications: new Map()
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
    return Object.entries(query).every(([key, value]) => mockSame(doc[key], value));
}

function mockWrap(map, raw, hidden = [], populated = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const h of hidden) delete obj[h];

    for (const [field, lookupMap] of populated) {
        const val = obj[field];
        if (val != null && lookupMap.has(String(val))) {
            const target = lookupMap.get(String(val));
            obj[field] = { _id: target._id, ...target };
            delete obj[field].passwordHash;
            delete obj[field].tokenVersion;
            delete obj[field].storageKey;
        }
    }

    obj.save = async function save() {
        const updated = { ...raw, ...this, updatedAt: new Date() };
        for (const [field] of populated) {
            if (updated[field] && typeof updated[field] === "object" && updated[field]._id) {
                updated[field] = updated[field]._id;
            }
        }
        delete updated.save;
        delete updated.toJSON;
        delete updated.toObject;
        map.set(String(updated._id), updated);
        this.updatedAt = updated.updatedAt;
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.toObject;
        delete copy.eventKey;
        for (const h of hidden) delete copy[h];
        return copy;
    };

    return obj;
}

function mockMakeQuery(map, single, query, hidden = []) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    const populated = [];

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
        if (single) return rows[0] ? mockWrap(map, rows[0], hidden, populated) : null;
        return rows.map((r) => mockWrap(map, r, hidden, populated));
    };

    const q = {
        select() { return q; },
        sort(s) { sortObj = s; return q; },
        skip(n) { skipN = n; return q; },
        limit(n) { limitN = n; return q; },
        populate(field) {
            if (field === "jobId") populated.push([field, mockStore.jobs]);
            if (field === "organizationId") populated.push([field, mockStore.orgs]);
            if (field === "candidateId") populated.push([field, mockStore.users]);
            if (field === "resumeId") populated.push([field, mockStore.resumes]);
            return q;
        },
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

jest.mock("../src/models/Job", () => ({
    ...jest.requireActual("../src/models/Job"),
    Job: {
        find: (q) => mockMakeQuery(mockStore.jobs, false, q),
        findOne: (q) => mockMakeQuery(mockStore.jobs, true, q),
        findById: (id) => mockMakeQuery(mockStore.jobs, true, { _id: id })
    }
}));

jest.mock("../src/models/Application", () => ({
    ...jest.requireActual("../src/models/Application"),
    Application: {
        find: (q) => mockMakeQuery(mockStore.applications, false, q),
        findOne: (q) => mockMakeQuery(mockStore.applications, true, q),
        countDocuments: async (q) =>
            Array.from(mockStore.applications.values()).filter((d) => mockMatch(d, q)).length
    }
}));

jest.mock("../src/models/Resume", () => ({
    ...jest.requireActual("../src/models/Resume"),
    Resume: {
        findById: (id) => mockMakeQuery(mockStore.resumes, true, { _id: id })
    }
}));

jest.mock("../src/models/Notification", () => ({
    ...jest.requireActual("../src/models/Notification"),
    Notification: {
        create: async (data) => {
            if (data.eventKey) {
                const dup = Array.from(mockStore.notifications.values()).find(
                    (n) => n.eventKey === data.eventKey
                );
                if (dup) {
                    const err = new Error("E11000 duplicate key error");
                    err.code = 11000;
                    throw err;
                }
            }
            const now = new Date();
            const doc = {
                _id: mockNewOid(),
                isRead: false,
                readAt: null,
                ...data,
                createdAt: now,
                updatedAt: now
            };
            mockStore.notifications.set(String(doc._id), doc);
            return mockWrap(mockStore.notifications, doc);
        },
        find: (q) => mockMakeQuery(mockStore.notifications, false, q),
        findOne: (q) => mockMakeQuery(mockStore.notifications, true, q),
        countDocuments: async (q) =>
            Array.from(mockStore.notifications.values()).filter((d) => mockMatch(d, q)).length,
        updateMany: async (q, update) => {
            let modifiedCount = 0;
            for (const [id, doc] of mockStore.notifications.entries()) {
                if (mockMatch(doc, q)) {
                    mockStore.notifications.set(id, { ...doc, ...(update.$set || {}) });
                    modifiedCount += 1;
                }
            }
            return { modifiedCount };
        }
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { createApplicationStatusNotification } = require("../src/services/notification.service");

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

describe("Phase 2: Application Tracking & Persistent Notifications", () => {
    let orgA;
    let orgB;
    let recA;
    let adminA;
    let recB;
    let candA;
    let candB;
    let jobA;
    let appA;
    let tokenRecA;
    let tokenAdminA;
    let tokenRecB;
    let tokenCandA;
    let tokenCandB;

    beforeEach(() => {
        Object.values(mockStore).forEach((m) => m.clear());

        orgA = { _id: mockNewOid(), name: "Acme Technologies", slug: "acme-tech", status: "active" };
        orgB = { _id: mockNewOid(), name: "Other Corp", slug: "other-corp", status: "active" };
        mockStore.orgs.set(String(orgA._id), orgA);
        mockStore.orgs.set(String(orgB._id), orgB);

        recA = makeUser("recruiter", "recA@acme.com", "Rec A", orgA._id);
        adminA = makeUser("admin", "adminA@acme.com", "Admin A", orgA._id);
        recB = makeUser("recruiter", "recB@other.com", "Rec B", orgB._id);
        candA = makeUser("candidate", "alice@example.com", "Alice Candidate");
        candB = makeUser("candidate", "bob@example.com", "Bob Candidate");

        tokenRecA = signAccessToken(recA);
        tokenAdminA = signAccessToken(adminA);
        tokenRecB = signAccessToken(recB);
        tokenCandA = signAccessToken(candA);
        tokenCandB = signAccessToken(candB);

        jobA = {
            _id: mockNewOid(),
            organizationId: orgA._id,
            title: "Junior DevOps Engineer",
            location: "Remote",
            status: "published",
            requiredSkills: ["Docker", "Git"],
            preferredSkills: [],
            createdAt: new Date()
        };
        mockStore.jobs.set(String(jobA._id), jobA);

        appA = {
            _id: mockNewOid(),
            jobId: jobA._id,
            candidateId: candA._id,
            organizationId: orgA._id,
            resumeId: null,
            coverLetter: "Excited to contribute!",
            status: "submitted",
            recruiterNotes: "SECRET_INTERNAL_NOTE_DO_NOT_LEAK",
            statusHistory: [
                {
                    actor: candA._id,
                    actorRole: "candidate",
                    previousStatus: null,
                    newStatus: "submitted",
                    note: "Application submitted",
                    changedAt: new Date()
                }
            ],
            appliedAt: new Date(),
            updatedAt: new Date()
        };
        mockStore.applications.set(String(appA._id), appA);
    });

    test("candidate views own applications with company name and never sees private recruiterNotes", async () => {
        const listRes = await request(app)
            .get("/api/v1/applications/me")
            .set("Authorization", `Bearer ${tokenCandA}`);
        expect(listRes.status).toBe(200);
        expect(listRes.body.data).toHaveLength(1);
        expect(listRes.body.data[0].organizationId.name).toBe("Acme Technologies");
        expect(listRes.body.data[0].jobId.title).toBe("Junior DevOps Engineer");
        expect(JSON.stringify(listRes.body)).not.toContain("SECRET_INTERNAL_NOTE_DO_NOT_LEAK");

        const detailRes = await request(app)
            .get(`/api/v1/applications/${appA._id}`)
            .set("Authorization", `Bearer ${tokenCandA}`);
        expect(detailRes.status).toBe(200);
        expect(detailRes.body.data.application.organizationId.name).toBe("Acme Technologies");
        expect(detailRes.body.data.application.recruiterNotes).toBeUndefined();

        // Candidate B cannot read Candidate A's application
        const crossUser = await request(app)
            .get(`/api/v1/applications/${appA._id}`)
            .set("Authorization", `Bearer ${tokenCandB}`);
        expect(crossUser.status).toBe(404);
    });

    test("enforces auth (401) and candidate-only RBAC (403) on notification endpoints", async () => {
        expect((await request(app).get("/api/v1/notifications")).status).toBe(401);
        expect(
            (await request(app).get("/api/v1/notifications").set("Authorization", `Bearer ${tokenRecA}`)).status
        ).toBe(403);
        expect(
            (await request(app).get("/api/v1/notifications").set("Authorization", `Bearer ${tokenAdminA}`)).status
        ).toBe(403);
    });

    test("recruiter status changes create candidate notifications with friendly labels (hired -> Selected), never leaking notes", async () => {
        await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "shortlisted", note: "Strong skills" })
            .expect(200);

        await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "interview", note: "Technical round scheduled" })
            .expect(200);

        await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "hired", note: "Offer extended" })
            .expect(200);

        const notifRes = await request(app)
            .get("/api/v1/notifications")
            .set("Authorization", `Bearer ${tokenCandA}`);
        expect(notifRes.status).toBe(200);
        expect(notifRes.body.data.unreadCount).toBe(3);
        expect(notifRes.body.data.items).toHaveLength(3);

        const serialized = JSON.stringify(notifRes.body);
        expect(serialized).toContain("Selected");
        expect(serialized).toContain("Acme Technologies");
        expect(serialized).not.toContain("SECRET_INTERNAL_NOTE_DO_NOT_LEAK");
        expect(serialized).not.toContain("eventKey");

        // Mark one notification read
        const firstId = notifRes.body.data.items[0]._id;
        const markOne = await request(app)
            .patch(`/api/v1/notifications/${firstId}/read`)
            .set("Authorization", `Bearer ${tokenCandA}`);
        expect(markOne.status).toBe(200);
        expect(markOne.body.data.notification.isRead).toBe(true);
        expect(markOne.body.data.unreadCount).toBe(2);

        // Candidate B cannot read or mark Candidate A's notification
        const crossNotif = await request(app)
            .patch(`/api/v1/notifications/${firstId}/read`)
            .set("Authorization", `Bearer ${tokenCandB}`);
        expect(crossNotif.status).toBe(404);

        const listB = await request(app)
            .get("/api/v1/notifications")
            .set("Authorization", `Bearer ${tokenCandB}`);
        expect(listB.body.data.items).toHaveLength(0);
        expect(listB.body.data.unreadCount).toBe(0);

        // Mark all read
        const markAll = await request(app)
            .patch("/api/v1/notifications/read-all")
            .set("Authorization", `Bearer ${tokenCandA}`);
        expect(markAll.status).toBe(200);
        expect(markAll.body.data.unreadCount).toBe(0);
        expect(markAll.body.data.updatedCount).toBe(2);
    });

    test("prevents invalid transitions, cross-org updates, and duplicate notifications", async () => {
        // Cross-org recruiter cannot update Org A application
        const crossOrg = await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecB}`)
            .send({ status: "shortlisted" });
        expect(crossOrg.status).toBe(404);

        // Invalid status jump (submitted -> hired) does not create notification
        const badJump = await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "hired" });
        expect(badJump.status).toBe(400);

        // Same status repeat (submitted -> submitted) rejected, no notification
        const repeatStatus = await request(app)
            .patch(`/api/v1/applications/${appA._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "submitted" });
        expect(repeatStatus.status).toBe(400);
        expect(mockStore.notifications.size).toBe(0);

        // Duplicate eventKey idempotency check
        const first = await createApplicationStatusNotification({
            recipientId: candA._id,
            organizationId: orgA._id,
            applicationId: appA._id,
            jobTitle: jobA.title,
            organizationName: orgA.name,
            previousStatus: "submitted",
            newStatus: "shortlisted",
            historyCount: 2
        });
        const dup = await createApplicationStatusNotification({
            recipientId: candA._id,
            organizationId: orgA._id,
            applicationId: appA._id,
            jobTitle: jobA.title,
            organizationName: orgA.name,
            previousStatus: "submitted",
            newStatus: "shortlisted",
            historyCount: 2
        });
        expect(first).toBeTruthy();
        expect(dup).toBeNull();
        expect(mockStore.notifications.size).toBe(1);
    });

    test("admin analytics returns recentActivity without private recruiterNotes or candidate emails", async () => {
        const res = await request(app)
            .get("/api/v1/recruiter/intelligence/analytics")
            .set("Authorization", `Bearer ${tokenAdminA}`);
        expect(res.status).toBe(200);
        expect(res.body.data.recentActivity).toHaveLength(1);
        expect(res.body.data.recentActivity[0].jobTitle).toBe("Junior DevOps Engineer");
        const bodyStr = JSON.stringify(res.body);
        expect(bodyStr).not.toContain("SECRET_INTERNAL_NOTE_DO_NOT_LEAK");
        expect(bodyStr).not.toContain("alice@example.com");
    });
});
