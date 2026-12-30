process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.RAZORPAY_KEY_ID = "rzp_test_assessment123";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_123456";

const crypto = require("crypto");
const mockMongoose = require("mongoose");
const mockStore = {
    users: new Map(),
    orgs: new Map(),
    applications: new Map(),
    questions: new Map(),
    assessments: new Map(),
    attempts: new Map(),
    assignments: new Map(),
    coupons: new Map(),
    configs: new Map(),
    payments: new Map(),
    auditLogs: new Map()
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
            if ("$gt" in cond) return val != null && new Date(val).getTime() > new Date(cond.$gt).getTime();
            if ("$gte" in cond) return val != null && new Date(val).getTime() >= new Date(cond.$gte).getTime();
            if ("$lte" in cond) return val != null && new Date(val).getTime() <= new Date(cond.$lte).getTime();
            return true;
        }
        if (cond === null) return val === null || val === undefined;
        if (Array.isArray(val)) return val.map(String).includes(String(cond));
        return String(val) === String(cond);
    });
}

function mockProjectSelect(doc, selectStr) {
    if (!selectStr || typeof selectStr !== "string") return { ...doc };
    const tokens = selectStr.trim().split(/\s+/);
    const hasInclude = tokens.some((t) => !t.startsWith("+") && !t.startsWith("-"));
    if (!hasInclude) {
        return { ...doc };
    }
    const out = { _id: doc._id };
    for (const t of tokens) {
        const key = t.replace(/^[+-]/, "");
        if (key in doc) out[key] = doc[key];
    }
    return out;
}

function mockPopulate(doc, popSpec) {
    if (!doc || !popSpec) return doc;
    const copy = { ...doc };
    if (popSpec === "candidateId" && mockStore.users.has(String(copy.candidateId))) {
        const u = mockStore.users.get(String(copy.candidateId));
        copy.candidateId = { _id: u._id, fullName: u.fullName, email: u.email };
    }
    if (popSpec === "assessmentId" && mockStore.assessments.has(String(copy.assessmentId))) {
        const a = mockStore.assessments.get(String(copy.assessmentId));
        copy.assessmentId = { ...a };
    }
    if (popSpec === "organizationId" && mockStore.orgs.has(String(copy.organizationId))) {
        const o = mockStore.orgs.get(String(copy.organizationId));
        copy.organizationId = { _id: o._id, name: o.name };
    }
    if (popSpec === "couponId" && copy.couponId && mockStore.coupons.has(String(copy.couponId))) {
        copy.couponId = { ...mockStore.coupons.get(String(copy.couponId)) };
    }
    if (popSpec === "attemptId" && copy.attemptId && mockStore.attempts.has(String(copy.attemptId))) {
        copy.attemptId = { ...mockStore.attempts.get(String(copy.attemptId)) };
    }
    return copy;
}

function mockWrap(map, raw, selectStr = null, pops = []) {
    if (!raw) return null;
    let data = selectStr ? mockProjectSelect(raw, selectStr) : { ...raw };
    for (const p of pops) data = mockPopulate(data, p);
    const obj = { ...data };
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
        delete copy.razorpaySignature;
        return copy;
    };
    return obj;
}

function mockQuery(map, single, query) {
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    let selectStr = null;
    const pops = [];
    const exec = async () => {
        let rows = [...map.values()].filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);
        if (single) return rows[0] ? mockWrap(map, rows[0], selectStr, pops) : null;
        return rows.map((r) => mockWrap(map, r, selectStr, pops));
    };
    const q = {
        select: (s) => { selectStr = s; return q; },
        populate: (path) => { pops.push(path); return q; },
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
            if (update.$set) Object.assign(doc, update.$set);
            return { modifiedCount: 1 };
        },
        findOneAndUpdate: async (q, update) => {
            let doc = [...map.values()].find((d) => mockMatches(d, q));
            if (!doc) {
                if (!update.$setOnInsert) return null;
                doc = { _id: mockOid(), createdAt: new Date(), updatedAt: new Date(), ...defaults, ...update.$setOnInsert };
                map.set(String(doc._id), doc);
            }
            if (update.$set) Object.assign(doc, update.$set);
            doc.updatedAt = new Date();
            return mockWrap(map, doc);
        },
        deleteOne: async (q) => {
            for (const [k, d] of map.entries()) {
                if (mockMatches(d, q)) {
                    map.delete(k);
                    return { deletedCount: 1 };
                }
            }
            return { deletedCount: 0 };
        }
    };
}

let mockOrderCounter = 0;
jest.mock("../src/config/razorpay", () => ({
    getRazorpayCredentials: () => ({ keyId: "rzp_test_assessment123", keySecret: "rzp_test_secret_123456", webhookSecret: "" }),
    getRazorpayClient: () => ({
        orders: {
            create: async (payload) => {
                mockOrderCounter += 1;
                return { id: `order_mock_${mockOrderCounter}`, amount: payload.amount, currency: payload.currency };
            }
        }
    }),
    isRazorpayConfigured: () => true,
    isTestModeConfigured: () => true,
    isWebhookConfigured: () => false
}));

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    DEFAULT_RECRUITER_PERMISSIONS: { canAssignAssessments: true, canViewAssessmentResults: true, canManageOrgAssessments: false },
    User: mockMakeModel(mockStore.users, { status: "active", tokenVersion: 0 })
}));
jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    ORGANIZATION_VERIFICATION_STATUSES: ["unverified", "pending", "verified", "rejected"],
    Organization: mockMakeModel(mockStore.orgs, { status: "active", verificationStatus: "verified" })
}));
jest.mock("../src/models/Application", () => ({
    APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "rejected", "interview", "hired", "withdrawn"],
    ACTIVE_APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "interview", "hired", "rejected"],
    Application: mockMakeModel(mockStore.applications, { status: "submitted" })
}));
jest.mock("../src/models/AssessmentQuestion", () => ({
    AssessmentQuestion: mockMakeModel(mockStore.questions, { scope: "global", organizationId: null, status: "pending_review", usageCount: 0 })
}));
jest.mock("../src/models/Assessment", () => ({
    Assessment: mockMakeModel(mockStore.assessments, { scope: "global", organizationId: null, status: "draft", questionIds: [], randomizeQuestions: false, randomizeOptions: true })
}));
jest.mock("../src/models/AssessmentAttempt", () => ({
    AssessmentAttempt: mockMakeModel(mockStore.attempts, { status: "in_progress", answers: [], monitoringEvents: [] })
}));
jest.mock("../src/models/AssessmentAssignment", () => ({
    AssessmentAssignment: mockMakeModel(mockStore.assignments, { status: "assigned" })
}));
jest.mock("../src/models/DiscountCoupon", () => ({
    DiscountCoupon: mockMakeModel(mockStore.coupons, { status: "active", planId: "premium_monthly" })
}));
jest.mock("../src/models/AssessmentConfiguration", () => ({
    AssessmentConfiguration: mockMakeModel(mockStore.configs, { key: "default" })
}));
jest.mock("../src/models/Payment", () => ({
    PAYMENT_STATUSES: ["created", "verified", "captured", "failed", "refunded"],
    ACTIVE_PREMIUM_STATUSES: ["verified", "captured"],
    Payment: mockMakeModel(mockStore.payments, { status: "created", currency: "INR" })
}));
jest.mock("../src/models/AuditLog", () => ({
    AuditLog: mockMakeModel(mockStore.auditLogs, { severity: "info", result: "success" })
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { normalizeQuestionHash } = require("../src/config/assessmentCatalog");

function makeApprovedQuestion(subject, idx, scope = "global", organizationId = null) {
    return {
        _id: mockOid(),
        scope,
        organizationId,
        subject,
        category: "cloud_devops",
        topic: `Topic ${idx}`,
        difficulty: "beginner",
        questionText: `Question ${idx} for ${subject} testing core concepts?`,
        questionHash: normalizeQuestionHash(`Question ${idx} for ${subject} testing core concepts?`),
        options: ["Correct Answer", "Wrong 1", "Wrong 2", "Wrong 3"],
        correctOptionIndex: 0,
        explanation: `Because option 0 is correct for ${idx}.`,
        estimatedSeconds: 60,
        source: "manual",
        status: "approved"
    };
}

describe("Multi-Tenant Assessments, Security Grading & Merit Coupon Integration", () => {
    let superAdmin;
    let orgA;
    let orgB;
    let adminA;
    let adminB;
    let recruiterA;
    let cand1;
    let cand2;
    let tokens;
    let globalQs;

    beforeEach(() => {
        for (const m of Object.values(mockStore)) m.clear();
        mockOrderCounter = 0;

        orgA = { _id: mockOid(), name: "Alpha Corp", status: "active" };
        orgB = { _id: mockOid(), name: "Beta Corp", status: "active" };
        mockStore.orgs.set(String(orgA._id), orgA);
        mockStore.orgs.set(String(orgB._id), orgB);

        superAdmin = { _id: mockOid(), fullName: "Owner", email: "owner@tiq.test", role: "super_admin", organizationId: null, status: "active", tokenVersion: 0 };
        adminA = { _id: mockOid(), fullName: "Admin A", email: "aa@alpha.test", role: "admin", organizationId: orgA._id, status: "active", tokenVersion: 0 };
        adminB = { _id: mockOid(), fullName: "Admin B", email: "ab@beta.test", role: "admin", organizationId: orgB._id, status: "active", tokenVersion: 0 };
        recruiterA = { _id: mockOid(), fullName: "Rec A", email: "ra@alpha.test", role: "recruiter", organizationId: orgA._id, status: "active", tokenVersion: 0, permissions: { canAssignAssessments: true, canViewAssessmentResults: true, canManageOrgAssessments: false } };
        cand1 = { _id: mockOid(), fullName: "Alice", email: "alice@test.com", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };
        cand2 = { _id: mockOid(), fullName: "Bob", email: "bob@test.com", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };

        for (const u of [superAdmin, adminA, adminB, recruiterA, cand1, cand2]) {
            mockStore.users.set(String(u._id), u);
        }

        // cand1 applied to orgA; cand2 did NOT apply to orgA
        const app1 = { _id: mockOid(), organizationId: orgA._id, candidateId: cand1._id, status: "submitted" };
        mockStore.applications.set(String(app1._id), app1);

        tokens = {
            superAdmin: signAccessToken(superAdmin),
            adminA: signAccessToken(adminA),
            adminB: signAccessToken(adminB),
            recruiterA: signAccessToken(recruiterA),
            cand1: signAccessToken(cand1),
            cand2: signAccessToken(cand2)
        };

        globalQs = [0, 1, 2, 3, 4].map((i) => makeApprovedQuestion("docker", i, "global", null));
        for (const q of globalQs) mockStore.questions.set(String(q._id), q);
    });

    test("Org Admin browses global library without answer keys, builds org assessment, isolates Org B, and enforces recruiter permissions", async () => {
        const libRes = await request(app)
            .get("/api/v1/organization/assessments/library/questions")
            .set("Authorization", `Bearer ${tokens.adminA}`);
        expect(libRes.status).toBe(200);
        expect(libRes.body.data).toHaveLength(5);
        for (const q of libRes.body.data) {
            expect(q).not.toHaveProperty("correctOptionIndex");
            expect(q).not.toHaveProperty("explanation");
        }

        // Org A creates a custom approved question
        const customRes = await request(app)
            .post("/api/v1/organization/assessments/questions")
            .set("Authorization", `Bearer ${tokens.adminA}`)
            .send({
                subject: "docker",
                topic: "Custom Org Topic",
                difficulty: "intermediate",
                questionText: "Which internal port does Alpha Corp API listen on?",
                options: ["8080", "3000", "443", "5000"],
                correctOptionIndex: 0,
                explanation: "Alpha Corp runs on 8080.",
                status: "approved"
            });
        expect(customRes.status).toBe(201);

        // Org A creates & publishes assessment mixing 4 global + 1 custom question
        const orgAssessRes = await request(app)
            .post("/api/v1/organization/assessments")
            .set("Authorization", `Bearer ${tokens.adminA}`)
            .send({
                title: "Alpha Docker Screening",
                subject: "docker",
                difficulty: "beginner",
                durationSeconds: 900,
                totalQuestions: 5,
                totalMarks: 50,
                questionIds: [...globalQs.slice(0, 4).map((q) => String(q._id)), customRes.body.data.question._id],
                status: "published"
            });
        expect(orgAssessRes.status).toBe(201);
        const orgAssessId = orgAssessRes.body.data.assessment._id;

        // Org B CANNOT access Org A's assessment
        const crossOrg = await request(app)
            .get(`/api/v1/organization/assessments/${orgAssessId}`)
            .set("Authorization", `Bearer ${tokens.adminB}`);
        expect(crossOrg.status).toBe(404);

        // Org A CANNOT assign to unrelated candidate (cand2 never applied to Org A)
        const badAssign = await request(app)
            .post(`/api/v1/organization/assessments/${orgAssessId}/assignments`)
            .set("Authorization", `Bearer ${tokens.adminA}`)
            .send({ candidateId: String(cand2._id), deadlineAt: new Date(Date.now() + 86400000).toISOString() });
        expect(badAssign.status).toBe(403);

        // Recruiter A blocked from Global Question Bank
        const recGlobal = await request(app)
            .get("/api/v1/super-admin/assessments/questions")
            .set("Authorization", `Bearer ${tokens.recruiterA}`);
        expect(recGlobal.status).toBe(403);

        // Admin A revokes recruiter A's assign permission -> recruiter gets 403!
        const permRes = await request(app)
            .patch(`/api/v1/organization/members/${recruiterA._id}/permissions`)
            .set("Authorization", `Bearer ${tokens.adminA}`)
            .send({ canAssignAssessments: false });
        expect(permRes.status).toBe(200);

        const deniedAssign = await request(app)
            .post(`/api/v1/recruiter/assessments/${orgAssessId}/assignments`)
            .set("Authorization", `Bearer ${tokens.recruiterA}`)
            .send({ candidateId: String(cand1._id), deadlineAt: new Date(Date.now() + 86400000).toISOString() });
        expect(deniedAssign.status).toBe(403);
    });

    test("candidate completes global assessment (no answers leaked, atomic submit, mints 30% coupon) and redeems in Razorpay TEST MODE", async () => {
        // Super Admin publishes global assessment
        const globalAssess = await request(app)
            .post("/api/v1/super-admin/assessments")
            .set("Authorization", `Bearer ${tokens.superAdmin}`)
            .send({
                title: "Docker Mastery Check",
                subject: "docker",
                difficulty: "beginner",
                durationSeconds: 900,
                totalQuestions: 5,
                questionIds: globalQs.map((q) => String(q._id)),
                status: "published"
            });
        expect(globalAssess.status).toBe(201);
        const assessId = globalAssess.body.data.assessment._id;

        // Candidate cannot delete global question used in assessment
        const delInUse = await request(app)
            .delete(`/api/v1/super-admin/assessments/questions/${globalQs[0]._id}`)
            .set("Authorization", `Bearer ${tokens.superAdmin}`);
        expect(delInUse.status).toBe(409);

        // Start attempt -> NO correctOptionIndex or explanation leaked!
        const startRes = await request(app)
            .post(`/api/v1/assessments/${assessId}/start`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ proctoringConsent: true });
        expect(startRes.status).toBe(201);
        const attemptId = startRes.body.data.attemptId;
        for (const q of startRes.body.data.questions) {
            expect(q).not.toHaveProperty("correctOptionIndex");
            expect(q).not.toHaveProperty("explanation");
        }

        // Answer all 5 questions correctly using displayed option text ("Correct Answer")
        const correctAnswers = startRes.body.data.questions.map((q) => ({
            questionId: q.questionId,
            selectedDisplayIndex: q.options.indexOf("Correct Answer")
        }));

        // Arbitrary question ID rejected
        const badSave = await request(app)
            .put(`/api/v1/assessments/attempts/${attemptId}/answers`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ answers: [{ questionId: String(mockOid()), selectedDisplayIndex: 0 }] });
        expect(badSave.status).toBe(400);

        // Submit atomically
        const subRes = await request(app)
            .post(`/api/v1/assessments/attempts/${attemptId}/submit`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ answers: correctAnswers, monitoringEvents: [{ type: "tab_hidden" }] });
        expect(subRes.status).toBe(200);
        expect(subRes.body.data.percentage).toBe(100);
        expect(subRes.body.data.grade).toBe("Excellent");
        expect(subRes.body.data.coupon.discountPercentage).toBe(30);
        expect(subRes.body.data.coupon.discountedAmountPaise).toBe(13930);
        const couponCode = subRes.body.data.coupon.code;

        // Duplicate submission blocked!
        const dupSub = await request(app)
            .post(`/api/v1/assessments/attempts/${attemptId}/submit`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ answers: correctAnswers });
        expect(dupSub.status).toBe(409);

        // Another candidate CANNOT view cand1's result
        const crossResult = await request(app)
            .get(`/api/v1/assessments/attempts/${attemptId}/result`)
            .set("Authorization", `Bearer ${tokens.cand2}`);
        expect(crossResult.status).toBe(404);

        // cand1 CAN view post-submission explanations
        const ownResult = await request(app)
            .get(`/api/v1/assessments/attempts/${attemptId}/result`)
            .set("Authorization", `Bearer ${tokens.cand1}`);
        expect(ownResult.status).toBe(200);
        expect(ownResult.body.data.review[0]).toHaveProperty("explanation");

        // cand2 CANNOT redeem cand1's coupon
        const crossCoupon = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokens.cand2}`)
            .send({ planId: "premium_monthly", couponCode });
        expect(crossCoupon.status).toBe(400);

        // cand1 creates discounted TEST MODE order (₹139.30 = 13930 paise)
        const orderRes = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ planId: "premium_monthly", couponCode });
        expect(orderRes.status).toBe(201);
        expect(orderRes.body.data.amount).toBe(13930);
        expect(orderRes.body.data.discountAmount).toBe(5970);
        const orderId = orderRes.body.data.orderId;

        // Invalid signature releases coupon reservation back to active!
        const badVerify = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ razorpay_order_id: orderId, razorpay_payment_id: "pay_bad", razorpay_signature: "0".repeat(64) });
        expect(badVerify.status).toBe(400);
        expect([...mockStore.coupons.values()][0].status).toBe("active");

        // Fresh order + valid HMAC signature redeems coupon!
        const order2 = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ planId: "premium_monthly", couponCode });
        expect(order2.status).toBe(201);
        const orderId2 = order2.body.data.orderId;
        const payId2 = "pay_valid_12345";
        const sig2 = crypto.createHmac("sha256", "rzp_test_secret_123456").update(`${orderId2}|${payId2}`).digest("hex");

        const verifyRes = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ razorpay_order_id: orderId2, razorpay_payment_id: payId2, razorpay_signature: sig2 });
        expect(verifyRes.status).toBe(200);
        expect(verifyRes.body.data.subscription.isPremium).toBe(true);
        expect([...mockStore.coupons.values()][0].status).toBe("redeemed");

        // Redeemed coupon CANNOT be reused!
        const reuseRes = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ planId: "premium_monthly", couponCode });
        expect(reuseRes.status).toBe(409);

        // Super Admin analytics & discounts report real stats
        const analytics = await request(app).get("/api/v1/super-admin/assessments/analytics").set("Authorization", `Bearer ${tokens.superAdmin}`);
        expect(analytics.status).toBe(200);
        expect(analytics.body.data.completedAttempts).toBe(1);
        expect(analytics.body.data.averageScore).toBe(100);

        const discounts = await request(app).get("/api/v1/super-admin/assessments/discounts").set("Authorization", `Bearer ${tokens.superAdmin}`);
        expect(discounts.status).toBe(200);
        expect(discounts.body.data.stats.redeemed).toBe(1);
    });

    test("enforces server-side expiry and prevents org hiring assessment from minting platform coupons", async () => {
        const orgAssess = {
            _id: mockOid(),
            scope: "organization",
            organizationId: orgA._id,
            title: "Alpha Internal Test",
            subject: "docker",
            difficulty: "beginner",
            durationSeconds: 300,
            totalQuestions: 5,
            totalMarks: 5,
            questionIds: globalQs.map((q) => q._id),
            randomizeQuestions: false,
            randomizeOptions: false,
            status: "published"
        };
        mockStore.assessments.set(String(orgAssess._id), orgAssess);

        const asn = {
            _id: mockOid(),
            organizationId: orgA._id,
            assessmentId: orgAssess._id,
            candidateId: cand1._id,
            assignedBy: adminA._id,
            assignedByRole: "admin",
            availableFrom: new Date(Date.now() - 3600000),
            deadlineAt: new Date(Date.now() + 86400000),
            status: "assigned"
        };
        mockStore.assignments.set(String(asn._id), asn);

        const started = await request(app)
            .post(`/api/v1/assessments/${orgAssess._id}/start`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ assignmentId: String(asn._id) });
        expect(started.status).toBe(201);
        const attemptId = started.body.data.attemptId;

        // Simulate server deadline already passed
        const rawAttempt = mockStore.attempts.get(attemptId);
        rawAttempt.expiresAt = new Date(Date.now() - 60000);

        const lateSave = await request(app)
            .put(`/api/v1/assessments/attempts/${attemptId}/answers`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ answers: [{ questionId: String(globalQs[0]._id), selectedDisplayIndex: 0 }] });
        expect(lateSave.status).toBe(410);

        const autoSub = await request(app)
            .post(`/api/v1/assessments/attempts/${attemptId}/submit`)
            .set("Authorization", `Bearer ${tokens.cand1}`)
            .send({ answers: [{ questionId: String(globalQs[0]._id), selectedDisplayIndex: 0 }] });
        expect(autoSub.status).toBe(200);
        expect(autoSub.body.data.status).toBe("auto_submitted");
        // Late answer was ignored & no platform coupon minted for org assessment
        expect(autoSub.body.data.correctCount).toBe(0);
        expect(autoSub.body.data.coupon).toBeNull();
        expect(mockStore.assignments.get(String(asn._id)).status).toBe("completed");
    });
});
