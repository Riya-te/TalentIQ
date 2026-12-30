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
    refreshTokens: new Map(),
    settings: new Map()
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
            if ("$exists" in cond && Boolean(val !== undefined) !== cond.$exists) return false;
            if ("$in" in cond && !cond.$in.map(String).includes(String(val))) return false;
            if ("$gte" in cond && !(new Date(val).getTime() >= new Date(cond.$gte).getTime())) return false;
            if ("$lte" in cond && !(new Date(val).getTime() <= new Date(cond.$lte).getTime())) return false;
            return true;
        }
        return String(val) === String(cond);
    });
}

function mockPopulateDoc(doc) {
    if (!doc) return null;
    const copy = { ...doc };
    if (copy.userId && mockStore.users.has(String(copy.userId))) {
        const u = mockStore.users.get(String(copy.userId));
        copy.userId = { _id: u._id, fullName: u.fullName, email: u.email, role: u.role, status: u.status };
    }
    if (copy.organizationId && mockStore.orgs.has(String(copy.organizationId))) {
        const o = mockStore.orgs.get(String(copy.organizationId));
        copy.organizationId = { _id: o._id, name: o.name, slug: o.slug, companyEmail: o.companyEmail, status: o.status, verificationStatus: o.verificationStatus };
    }
    if (copy.actorId && mockStore.users.has(String(copy.actorId))) {
        const a = mockStore.users.get(String(copy.actorId));
        copy.actorId = { _id: a._id, fullName: a.fullName, email: a.email, role: a.role };
    }
    if (copy.paymentId && mockStore.payments.has(String(copy.paymentId))) {
        const p = mockStore.payments.get(String(copy.paymentId));
        copy.paymentId = { _id: p._id, razorpayOrderId: p.razorpayOrderId, razorpayPaymentId: p.razorpayPaymentId, amount: p.amount, planId: p.planId, status: p.status };
    }
    if (copy.initiatedBy && mockStore.users.has(String(copy.initiatedBy))) {
        const i = mockStore.users.get(String(copy.initiatedBy));
        copy.initiatedBy = { _id: i._id, fullName: i.fullName, email: i.email };
    }
    return copy;
}

function mockWrap(map, raw, populate = false) {
    if (!raw) return null;
    const base = populate ? mockPopulateDoc(raw) : { ...raw };
    base.save = async function save() {
        const next = { ...raw, ...this, updatedAt: new Date() };
        delete next.save;
        delete next.toJSON;
        map.set(String(next._id), next);
        return this;
    };
    base.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.passwordHash;
        delete copy.tokenVersion;
        return copy;
    };
    return base;
}

function mockQuery(map, single, query) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    let doPop = false;
    const exec = async () => {
        let rows = [...map.values()].filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        if (single) return rows[0] ? mockWrap(map, rows[0], doPop) : null;
        return rows.map((r) => mockWrap(map, r, doPop));
    };
    const q = {
        select: () => q,
        populate: () => { doPop = true; return q; },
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
        },
        updateOne: async (q, update) => {
            const doc = [...map.values()].find((d) => mockMatches(d, q));
            if (!doc) return { modifiedCount: 0 };
            if (update.$inc) for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] || 0) + v;
            if (update.$set) Object.assign(doc, update.$set);
            return { modifiedCount: 1 };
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
        findOneAndUpdate: async (q, update) => {
            let doc = [...map.values()].find((d) => mockMatches(d, q));
            if (!doc) {
                doc = { _id: mockOid(), createdAt: new Date(), updatedAt: new Date(), ...defaults, ...(update.$setOnInsert || {}) };
                map.set(String(doc._id), doc);
            }
            if (update.$set) {
                for (const [k, v] of Object.entries(update.$set)) {
                    if (k.includes(".")) {
                        const [root, child] = k.split(".");
                        doc[root] = { ...(doc[root] || {}), [child]: v };
                    } else {
                        doc[k] = v;
                    }
                }
            }
            doc.updatedAt = new Date();
            return mockWrap(map, doc);
        },
        findByIdAndDelete: async (id) => {
            const doc = map.get(String(id));
            if (!doc) return null;
            map.delete(String(id));
            return mockWrap(map, doc);
        }
    };
}

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: mockMakeModel(mockStore.users, { status: "active", tokenVersion: 0 })
}));
jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    ORGANIZATION_VERIFICATION_STATUSES: ["unverified", "pending", "verified", "rejected"],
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
    Invoice: mockMakeModel(mockStore.invoices, { isTestMode: true, documentType: "payment_receipt", currency: "INR" })
}));
jest.mock("../src/models/Expense", () => ({
    EXPENSE_CATEGORIES: ["hosting", "database", "ai_api", "ml_service", "storage", "payment_fees", "domain", "other"],
    EXPENSE_ENTRY_SOURCES: ["manual", "imported"],
    Expense: mockMakeModel(mockStore.expenses, { isEstimated: true, entrySource: "manual", currency: "INR" })
}));
jest.mock("../src/models/Resume", () => ({
    Resume: mockMakeModel(mockStore.resumes, { fileSize: 0, storageProvider: "local" })
}));
jest.mock("../src/models/UsageEvent", () => ({
    USAGE_SERVICES: ["gemini_api", "ml_service", "storage", "youtube_api", "database"],
    USAGE_STATUSES: ["success", "error", "fallback"],
    UsageEvent: mockMakeModel(mockStore.usageEvents, { units: 1, status: "success" })
}));
jest.mock("../src/models/AuditLog", () => ({
    AUDIT_CATEGORIES: ["auth", "user", "organization", "payment", "refund", "expense", "subscription", "settings", "security", "system"],
    AUDIT_SEVERITIES: ["info", "warning", "critical"],
    AUDIT_RESULTS: ["success", "failure"],
    AuditLog: mockMakeModel(mockStore.auditLogs, { severity: "info", result: "success" })
}));
jest.mock("../src/models/RefreshToken", () => ({
    RefreshToken: mockMakeModel(mockStore.refreshTokens, { revokedAt: null })
}));
jest.mock("../src/models/PlatformSetting", () => ({
    PlatformSetting: mockMakeModel(mockStore.settings, { key: "default" })
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { toCsv } = require("../src/utils/csv");

describe("Super Admin Control Center Comprehensive Upgrade", () => {
    let superAdmin;
    let candidate1;
    let candidate2;
    let recruiter;
    let org1;
    let superToken;
    let recToken;

    beforeEach(() => {
        for (const m of Object.values(mockStore)) m.clear();

        org1 = { _id: mockOid(), name: "Acme Labs", slug: "acme-labs", companyEmail: "hr@acme.test", industry: "AI", status: "active", verificationStatus: "pending", createdAt: new Date() };
        mockStore.orgs.set(String(org1._id), org1);

        superAdmin = { _id: mockOid(), fullName: "Owner", email: "owner@tiq.test", role: "super_admin", organizationId: null, status: "active", tokenVersion: 0, createdAt: new Date(), lastLoginAt: new Date() };
        candidate1 = { _id: mockOid(), fullName: "=SUM(A1)", email: "c1@tiq.test", role: "candidate", organizationId: null, status: "active", tokenVersion: 0, createdAt: new Date(), lastLoginAt: new Date() };
        candidate2 = { _id: mockOid(), fullName: "Bob Free", email: "c2@tiq.test", role: "candidate", organizationId: null, status: "active", tokenVersion: 0, createdAt: new Date(), lastLoginAt: null };
        recruiter = { _id: mockOid(), fullName: "Rec", email: "rec@acme.test", role: "recruiter", organizationId: org1._id, status: "active", tokenVersion: 0, createdAt: new Date() };

        for (const u of [superAdmin, candidate1, candidate2, recruiter]) mockStore.users.set(String(u._id), u);
        superToken = signAccessToken(superAdmin);
        recToken = signAccessToken(recruiter);
    });

    test("computes exact candidate conversion rate (excludes applications), renewals, and MAU", async () => {
        const pay1 = { _id: mockOid(), userId: candidate1._id, planId: "premium_monthly", billingScope: "candidate", amount: 19900, originalAmount: 19900, discountAmount: 0, razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", status: "verified", isTestMode: true, environment: "test", subscriptionExpiresAt: new Date(Date.now() + 30 * 86400000), createdAt: new Date() };
        const pay2 = { _id: mockOid(), userId: candidate1._id, planId: "premium_monthly", billingScope: "candidate", amount: 19900, razorpayOrderId: "order_2", status: "verified", isTestMode: true, environment: "test", subscriptionExpiresAt: new Date(Date.now() + 60 * 86400000), createdAt: new Date() };
        mockStore.payments.set(String(pay1._id), pay1);
        mockStore.payments.set(String(pay2._id), pay2);

        // Add 5 unrelated applications — must NOT affect conversion rate!
        for (let i = 0; i < 5; i += 1) {
            const aid = mockOid();
            mockStore.applications.set(String(aid), { _id: aid, organizationId: org1._id, createdAt: new Date() });
        }

        const res = await request(app).get("/api/v1/super-admin/overview").set("Authorization", `Bearer ${superToken}`);
        expect(res.status).toBe(200);
        // 1 premium / 2 eligible candidates = 50%
        expect(res.body.data.conversion.eligibleCandidates).toBe(2);
        expect(res.body.data.conversion.premiumCandidates).toBe(1);
        expect(res.body.data.conversion.freeCandidates).toBe(1);
        expect(res.body.data.conversion.candidateConversionRate).toBe(50);
        expect(res.body.data.conversion.candidateRenewals).toBe(1);
        expect(res.body.data.platform.monthlyActiveUsers).toBe(2);
        expect(res.body.data.financial.verifiedLiveRevenueInr).toBe(0);
        expect(res.body.data.financial.testModeTransactionValueInr).toBe(398);
    });

    test("generates idempotent TEST MODE payment receipts (no fake GST), downloads HTML, and neutralizes CSV formulas", async () => {
        const pay = { _id: mockOid(), userId: candidate1._id, planId: "premium_monthly", billingScope: "candidate", amount: 19900, originalAmount: 24900, discountAmount: 5000, razorpayOrderId: "order_rcpt", razorpayPaymentId: "pay_rcpt", status: "verified", isTestMode: true, environment: "test", createdAt: new Date() };
        mockStore.payments.set(String(pay._id), pay);

        const gen1 = await request(app)
            .post("/api/v1/super-admin/invoices/generate")
            .set("Authorization", `Bearer ${superToken}`)
            .send({ paymentId: String(pay._id) });
        expect(gen1.status).toBe(201);
        expect(gen1.body.data.invoice.documentType).toBe("payment_receipt");
        expect(gen1.body.data.invoice.isTestMode).toBe(true);
        expect(gen1.body.data.invoice.discountAmountPaise).toBe(5000);

        // Idempotent second call returns existing receipt
        const gen2 = await request(app)
            .post("/api/v1/super-admin/invoices/generate")
            .set("Authorization", `Bearer ${superToken}`)
            .send({ paymentId: String(pay._id) });
        expect(gen2.status).toBe(200);
        expect(gen2.body.data.created).toBe(false);

        const dl = await request(app)
            .get(`/api/v1/super-admin/invoices/${gen1.body.data.invoice._id}/download`)
            .set("Authorization", `Bearer ${superToken}`);
        expect(dl.status).toBe(200);
        expect(dl.text).toContain("TEST / SIMULATED");
        expect(dl.text).toContain("Payment Receipt");

        // CSV formula injection neutralization for "=SUM(A1)"
        const csvRes = await request(app)
            .get("/api/v1/super-admin/payments/export")
            .set("Authorization", `Bearer ${superToken}`);
        expect(csvRes.status).toBe(200);
        expect(csvRes.text).toContain("'=SUM(A1)");
        expect(toCsv([{ label: "Cell", key: "c" }], [{ c: "=CMD()" }])).toBe("Cell\r\n'=CMD()");

        // Financial report separates test from live
        const rep = await request(app).get("/api/v1/super-admin/reports/financial").set("Authorization", `Bearer ${superToken}`);
        expect(rep.status).toBe(200);
        expect(rep.body.data.monthlySummary[0].liveRevenueInr).toBe(0);
        expect(rep.body.data.monthlySummary[0].testValueInr).toBe(199);
    });

    test("requires suspension reason, allows org rejection, logs 403 authorization denials, and blocks audit edits", async () => {
        // Missing reason on suspend must fail 400
        const badSuspend = await request(app)
            .patch(`/api/v1/super-admin/users/${candidate2._id}/status`)
            .set("Authorization", `Bearer ${superToken}`)
            .send({ status: "suspended" });
        expect(badSuspend.status).toBe(400);

        const goodSuspend = await request(app)
            .patch(`/api/v1/super-admin/users/${candidate2._id}/status`)
            .set("Authorization", `Bearer ${superToken}`)
            .send({ status: "suspended", reason: "Abuse report verified" });
        expect(goodSuspend.status).toBe(200);
        expect(mockStore.users.get(String(candidate2._id)).tokenVersion).toBe(1);

        // Organization rejection works and logs audit
        const rejOrg = await request(app)
            .patch(`/api/v1/super-admin/organizations/${org1._id}/verification`)
            .set("Authorization", `Bearer ${superToken}`)
            .send({ verificationStatus: "rejected", notes: "Domain mismatch" });
        expect(rejOrg.status).toBe(200);
        expect(rejOrg.body.data.organization.verificationStatus).toBe("rejected");

        // Recruiter denied -> logs authorization.denied warning
        const deny = await request(app).get("/api/v1/super-admin/audit-logs").set("Authorization", `Bearer ${recToken}`);
        expect(deny.status).toBe(403);

        // Audit logs remain append-only (no DELETE endpoint)
        const delAttempt = await request(app).delete(`/api/v1/super-admin/audit-logs/${mockOid()}`).set("Authorization", `Bearer ${superToken}`);
        expect(delAttempt.status).toBe(404);

        const auditRes = await request(app).get("/api/v1/super-admin/audit-logs").set("Authorization", `Bearer ${superToken}`);
        expect(auditRes.status).toBe(200);
        const actions = auditRes.body.data.map((l) => l.action);
        expect(actions).toContain("user.suspended");
        expect(actions).toContain("organization.verification_updated");
        expect(actions).toContain("authorization.denied");

        const auditCsv = await request(app).get("/api/v1/super-admin/audit-logs/export").set("Authorization", `Bearer ${superToken}`);
        expect(auditCsv.status).toBe(200);
        expect(auditCsv.text).toContain("authorization.denied");
    });

    test("persists non-secret platform settings and logs settings.updated audit event", async () => {
        const before = await request(app).get("/api/v1/super-admin/settings").set("Authorization", `Bearer ${superToken}`);
        expect(before.status).toBe(200);
        expect(before.body.data.persisted).toBe(false);
        expect(before.body.data.subscriptionConfig.razorpayMode).toBe("test_mode_locked");

        const saved = await request(app)
            .patch("/api/v1/super-admin/settings")
            .set("Authorization", `Bearer ${superToken}`)
            .send({
                platformName: "TalentIQ Enterprise",
                supportEmail: "support@talentiq.test",
                auditRetentionDays: 730,
                assessmentDefaults: { passingScorePercent: 75, discountPercentOnPass: 15, maxAttemptsPerMonth: 2 }
            });
        expect(saved.status).toBe(200);
        expect(saved.body.data.persisted).toBe(true);
        expect(saved.body.data.settings.auditRetentionDays).toBe(730);
        expect(saved.body.data.settings.assessmentDefaults.passingScorePercent).toBe(75);

        const after = await request(app).get("/api/v1/super-admin/settings").set("Authorization", `Bearer ${superToken}`);
        expect(after.body.data.persisted).toBe(true);
        expect(after.body.data.settings.platformName).toBe("TalentIQ Enterprise");
    });
});
