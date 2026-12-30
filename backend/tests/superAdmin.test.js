process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

const mockStore = {
    users: new Map(),
    orgs: new Map(),
    invitations: new Map(),
    jobs: new Map(),
    applications: new Map(),
    payments: new Map(),
    refunds: new Map(),
    invoices: new Map(),
    expenses: new Map(),
    resumes: new Map(),
    usageEvents: new Map(),
    auditLogs: new Map(),
    refreshTokens: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSameVal(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    return String(a) === String(b);
}

function mockMatchesQuery(doc, query = {}) {
    return Object.entries(query || {}).every(([k, cond]) => {
        if (k === "$or") return cond.some((sub) => mockMatchesQuery(doc, sub));
        const val = doc[k];
        if (cond instanceof RegExp) return cond.test(String(val ?? ""));
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$exists" in cond) return cond.$exists ? val !== undefined : val === undefined;
            if ("$gt" in cond) return val != null && new Date(val).getTime() > new Date(cond.$gt).getTime();
        }
        return mockSameVal(val, cond);
    });
}

function mockWrapDoc(map, raw, hidden = []) {
    if (!raw) return null;
    const obj = { ...raw };
    obj.save = async function save() {
        const next = { ...raw, ...this, updatedAt: new Date() };
        delete next.save;
        delete next.toJSON;
        delete next.toObject;
        map.set(String(next._id), next);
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
    let skipN = 0;
    let limitN = null;
    const execute = async () => {
        let rows = [...map.values()].filter((d) => mockMatchesQuery(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        if (single) return rows[0] ? mockWrapDoc(map, rows[0], hidden) : null;
        return rows.map((r) => mockWrapDoc(map, r, hidden));
    };
    const q = {
        select: () => q,
        populate: () => q,
        sort: (s) => { sortObj = s; return q; },
        skip: (n) => { skipN = n; return q; },
        limit: (n) => { limitN = n; return q; },
        lean: () => execute(),
        then: (res, rej) => execute().then(res, rej)
    };
    return q;
}

function mockMakeModel(map, defaults = {}, hidden = []) {
    return {
        find: (q = {}) => mockMakeQuery(map, false, q, hidden),
        findOne: (q = {}) => mockMakeQuery(map, true, q, hidden),
        findById: (id) => mockMakeQuery(map, true, { _id: id }, hidden),
        countDocuments: async (q = {}) => [...map.values()].filter((d) => mockMatchesQuery(d, q)).length,
        create: async (data) => {
            const doc = { _id: mockNewOid(), createdAt: new Date(), updatedAt: new Date(), ...defaults, ...data };
            map.set(String(doc._id), doc);
            return mockWrapDoc(map, doc, hidden);
        },
        updateOne: async (q, update) => {
            const doc = [...map.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return { modifiedCount: 0 };
            if (update.$inc) {
                for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] || 0) + v;
            }
            if (update.$set) Object.assign(doc, update.$set);
            return { modifiedCount: 1 };
        },
        updateMany: async (q, update) => {
            let count = 0;
            for (const doc of map.values()) {
                if (mockMatchesQuery(doc, q)) {
                    if (update.$set) Object.assign(doc, update.$set);
                    count += 1;
                }
            }
            return { modifiedCount: count };
        },
        findByIdAndDelete: async (id) => {
            const doc = map.get(String(id));
            if (!doc) return null;
            map.delete(String(id));
            return mockWrapDoc(map, doc, hidden);
        }
    };
}

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: mockMakeModel(mockStore.users, { status: "active", tokenVersion: 0 }, ["passwordHash", "tokenVersion"])
}));
jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    ORGANIZATION_VERIFICATION_STATUSES: ["unverified", "pending", "verified"],
    Organization: mockMakeModel(mockStore.orgs, { status: "active", verificationStatus: "unverified" })
}));
jest.mock("../src/models/Invitation", () => ({
    INVITATION_STATUSES: ["pending", "accepted", "revoked", "expired"],
    Invitation: mockMakeModel(mockStore.invitations, { status: "pending" })
}));
jest.mock("../src/models/Job", () => ({
    JOB_STATUSES: ["draft", "published", "closed", "archived"],
    EMPLOYMENT_TYPES: ["full_time", "part_time", "contract", "internship", "temporary"],
    WORKPLACE_TYPES: ["onsite", "remote", "hybrid"],
    EXPERIENCE_LEVELS: ["entry", "mid", "senior", "lead", "executive"],
    Job: mockMakeModel(mockStore.jobs, { status: "draft" })
}));
jest.mock("../src/models/Application", () => ({
    APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "rejected", "interview", "hired", "withdrawn"],
    ACTIVE_APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "interview", "hired", "rejected"],
    Application: mockMakeModel(mockStore.applications, { status: "submitted" })
}));
jest.mock("../src/models/Payment", () => ({
    PAYMENT_STATUSES: ["created", "verified", "captured", "failed", "refunded"],
    ACTIVE_PREMIUM_STATUSES: ["verified", "captured"],
    Payment: mockMakeModel(mockStore.payments, { status: "created", refundedAmount: 0, billingScope: "candidate", currency: "INR" })
}));
jest.mock("../src/models/Refund", () => ({
    REFUND_STATUSES: ["recorded", "processed", "failed"],
    Refund: mockMakeModel(mockStore.refunds, { status: "recorded", isTestMode: true, currency: "INR" })
}));
jest.mock("../src/models/Invoice", () => ({
    Invoice: mockMakeModel(mockStore.invoices, { isTestMode: true, currency: "INR" })
}));
jest.mock("../src/models/Expense", () => ({
    EXPENSE_CATEGORIES: ["hosting", "database", "ai_api", "ml_service", "storage", "payment_fees", "domain", "other"],
    Expense: mockMakeModel(mockStore.expenses, { isEstimated: true, currency: "INR" })
}));
jest.mock("../src/models/UsageEvent", () => ({
    USAGE_SERVICES: ["gemini_api", "ml_service", "storage", "youtube_api", "database"],
    USAGE_STATUSES: ["success", "error", "fallback"],
    UsageEvent: mockMakeModel(mockStore.usageEvents, { units: 1, status: "success" })
}));
jest.mock("../src/models/Resume", () => ({
    Resume: mockMakeModel(mockStore.resumes, { fileSize: 0, storageProvider: "local" })
}));
jest.mock("../src/models/AuditLog", () => ({
    AuditLog: mockMakeModel(mockStore.auditLogs, { severity: "info" })
}));
jest.mock("../src/models/RefreshToken", () => ({
    RefreshToken: mockMakeModel(mockStore.refreshTokens, { revokedAt: null })
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");

describe("Phase 1: Dashboard Separation & Super Admin Core", () => {
    let orgA;
    let orgB;
    let superAdmin;
    let orgAdminA;
    let recruiterA;
    let candidateA;
    let tokens;

    beforeEach(() => {
        for (const m of Object.values(mockStore)) m.clear();

        orgA = { _id: mockNewOid(), name: "Acme Corp", slug: "acme", companyEmail: "hr@acme.test", status: "active", verificationStatus: "unverified", createdAt: new Date() };
        orgB = { _id: mockNewOid(), name: "Beta Corp", slug: "beta", companyEmail: "hr@beta.test", status: "active", verificationStatus: "unverified", createdAt: new Date() };
        mockStore.orgs.set(String(orgA._id), orgA);
        mockStore.orgs.set(String(orgB._id), orgB);

        superAdmin = { _id: mockNewOid(), fullName: "Platform Owner", email: "owner@talentiq.test", role: "super_admin", organizationId: null, status: "active", tokenVersion: 0, createdAt: new Date() };
        orgAdminA = { _id: mockNewOid(), fullName: "Acme Admin", email: "admin@acme.test", role: "admin", organizationId: orgA._id, status: "active", tokenVersion: 0, createdAt: new Date() };
        recruiterA = { _id: mockNewOid(), fullName: "Acme Recruiter", email: "rec@acme.test", role: "recruiter", organizationId: orgA._id, status: "active", tokenVersion: 0, createdAt: new Date() };
        candidateA = { _id: mockNewOid(), fullName: "Alice Candidate", email: "alice@example.test", role: "candidate", organizationId: null, status: "active", tokenVersion: 0, createdAt: new Date() };

        for (const u of [superAdmin, orgAdminA, recruiterA, candidateA]) {
            mockStore.users.set(String(u._id), u);
        }

        tokens = {
            superAdmin: signAccessToken(superAdmin),
            orgAdminA: signAccessToken(orgAdminA),
            recruiterA: signAccessToken(recruiterA),
            candidateA: signAccessToken(candidateA)
        };
    });

    test("blocks candidate, recruiter, and org admin from every /super-admin endpoint (403)", async () => {
        for (const roleToken of [tokens.candidateA, tokens.recruiterA, tokens.orgAdminA]) {
            for (const route of [
                "/api/v1/super-admin/overview",
                "/api/v1/super-admin/payments",
                "/api/v1/super-admin/users",
                "/api/v1/super-admin/organizations",
                "/api/v1/super-admin/expenses",
                "/api/v1/super-admin/audit-logs"
            ]) {
                const res = await request(app).get(route).set("Authorization", `Bearer ${roleToken}`);
                expect(res.status).toBe(403);
            }
        }
    });

    test("returns honest zeros when no financial or assessment records exist", async () => {
        const res = await request(app)
            .get("/api/v1/super-admin/overview")
            .set("Authorization", `Bearer ${tokens.superAdmin}`);

        expect(res.status).toBe(200);
        expect(res.body.data.financial.verifiedLiveRevenueInr).toBe(0);
        expect(res.body.data.financial.testModeTransactionValueInr).toBe(0);
        expect(res.body.data.financial.estimatedExpensesInr).toBe(0);
        expect(res.body.data.financial.estimatedOperatingResultInr).toBe(0);
        expect(res.body.data.financial.gatewayFeesInr).toBeNull();
        expect(res.body.data.platform.totalUsers).toBe(4);
        expect(res.body.data.platform.totalOrganizations).toBe(2);

        const assessRes = await request(app)
            .get("/api/v1/super-admin/assessments")
            .set("Authorization", `Bearer ${tokens.superAdmin}`);
        expect(assessRes.status).toBe(200);
        expect(assessRes.body.data.available).toBe(false);
        expect(assessRes.body.data.totalAttempts).toBe(0);
    });

    test("excludes legacy and explicit TEST MODE payments from verified live revenue and profit", async () => {
        // Legacy payment with NO isTestMode/environment field -> MUST be treated as TEST
        const legacyId = mockNewOid();
        mockStore.payments.set(String(legacyId), {
            _id: legacyId,
            userId: candidateA._id,
            planId: "premium_monthly",
            amount: 19900,
            currency: "INR",
            razorpayOrderId: "order_legacy_test",
            status: "verified",
            subscriptionExpiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
            createdAt: new Date()
        });

        // Explicit TEST MODE failed payment
        const failId = mockNewOid();
        mockStore.payments.set(String(failId), {
            _id: failId,
            userId: candidateA._id,
            planId: "premium_monthly",
            amount: 19900,
            currency: "INR",
            razorpayOrderId: "order_failed_test",
            status: "failed",
            isTestMode: true,
            environment: "test",
            createdAt: new Date()
        });

        // Add ₹100 estimated expense
        const expRes = await request(app)
            .post("/api/v1/super-admin/expenses")
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({
                title: "MongoDB Atlas Dev",
                category: "database",
                amountInr: 100,
                periodMonth: "2026-12",
                isEstimated: true
            });
        expect(expRes.status).toBe(201);

        const ov = await request(app)
            .get("/api/v1/super-admin/overview")
            .set("Authorization", `Bearer ${tokens.superAdmin}`);

        expect(ov.status).toBe(200);
        // Live revenue MUST remain 0 despite ₹199 test transaction!
        expect(ov.body.data.financial.verifiedLiveRevenueInr).toBe(0);
        expect(ov.body.data.financial.testModeTransactionValueInr).toBe(199);
        expect(ov.body.data.financial.estimatedExpensesInr).toBe(100);
        expect(ov.body.data.financial.estimatedOperatingResultInr).toBe(-100);
        expect(ov.body.data.financial.activeCandidateSubscriptions).toBe(1);
        expect(ov.body.data.financial.paymentSuccessRate).toBe(50);

        // Recording a test refund marks refund as TEST and logs audit entry
        const refRes = await request(app)
            .post("/api/v1/super-admin/refunds")
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({ paymentId: String(legacyId), reason: "Simulated test refund" });
        expect(refRes.status).toBe(201);
        expect(refRes.body.data.refund.isTestMode).toBe(true);
    });

    test("suspends users (revoking sessions), prevents self-suspension, verifies orgs, and records audit logs", async () => {
        // Self-suspension blocked
        const selfRes = await request(app)
            .patch(`/api/v1/super-admin/users/${superAdmin._id}/status`)
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({ status: "suspended" });
        expect(selfRes.status).toBe(400);

        // Suspend candidate -> bumps tokenVersion and writes audit log
        const suspendRes = await request(app)
            .patch(`/api/v1/super-admin/users/${candidateA._id}/status`)
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({ status: "suspended", reason: "Policy review" });
        expect(suspendRes.status).toBe(200);
        expect(mockStore.users.get(String(candidateA._id)).tokenVersion).toBe(1);

        // Verify organization
        const verifyOrg = await request(app)
            .patch(`/api/v1/super-admin/organizations/${orgA._id}/verification`)
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({ verificationStatus: "verified", notes: "Domain verified" });
        expect(verifyOrg.status).toBe(200);
        expect(verifyOrg.body.data.organization.verificationStatus).toBe("verified");

        const logsRes = await request(app)
            .get("/api/v1/super-admin/audit-logs")
            .set("Authorization", `Bearer ${tokens.superAdmin}`);
        expect(logsRes.status).toBe(200);
        expect(logsRes.body.data.length).toBeGreaterThanOrEqual(2);
    });

    test("organization /overview stays strictly single-org and blocks recruiters/candidates", async () => {
        mockStore.jobs.set("j1", { _id: mockNewOid(), organizationId: orgA._id, status: "published" });
        mockStore.jobs.set("j2", { _id: mockNewOid(), organizationId: orgB._id, status: "published" });
        mockStore.applications.set("a1", { _id: mockNewOid(), organizationId: orgA._id, status: "shortlisted" });
        mockStore.applications.set("a2", { _id: mockNewOid(), organizationId: orgB._id, status: "hired" });

        const candRes = await request(app)
            .get("/api/v1/organization/overview")
            .set("Authorization", `Bearer ${tokens.candidateA}`);
        expect(candRes.status).toBe(403);

        const recRes = await request(app)
            .get("/api/v1/organization/overview")
            .set("Authorization", `Bearer ${tokens.recruiterA}`);
        expect(recRes.status).toBe(403);

        const orgAdminRes = await request(app)
            .get("/api/v1/organization/overview")
            .set("Authorization", `Bearer ${tokens.orgAdminA}`);
        expect(orgAdminRes.status).toBe(200);
        expect(orgAdminRes.body.data.metrics.totalJobs).toBe(1);
        expect(orgAdminRes.body.data.metrics.totalApplications).toBe(1);
        expect(orgAdminRes.body.data.metrics.shortlistedCount).toBe(1);
        expect(orgAdminRes.body.data.metrics.hiredCount).toBe(0);
        expect(orgAdminRes.body.data.billing.billingStatus).toBe("not_enforced");
    });
});
