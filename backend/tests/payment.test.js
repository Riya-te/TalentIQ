const crypto = require("crypto");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const TEST_KEY_ID = "rzp_test_mockKeyId123456";
const TEST_KEY_SECRET = "mock_razorpay_key_secret_never_expose";
const TEST_WEBHOOK_SECRET = "mock_razorpay_webhook_secret_never_expose";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    payments: new Map()
};

const mockOrdersCreate = jest.fn();

jest.mock("razorpay", () => {
    return jest.fn().mockImplementation(() => ({
        orders: {
            create: mockOrdersCreate
        }
    }));
});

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

function mockWrap(raw, hidden = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const h of hidden) delete obj[h];

    obj.save = async function save() {
        if (this.razorpayPaymentId) {
            const dup = Array.from(mockStore.payments.values()).find(
                (p) => p.razorpayPaymentId === this.razorpayPaymentId && String(p._id) !== String(this._id)
            );
            if (dup) {
                const err = new Error("E11000 duplicate razorpayPaymentId");
                err.code = 11000;
                throw err;
            }
        }
        const updated = { ...raw, ...this, updatedAt: new Date() };
        delete updated.save;
        delete updated.toJSON;
        delete updated.toObject;
        mockStore.payments.set(String(updated._id), updated);
        this.updatedAt = updated.updatedAt;
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.toObject;
        delete copy.razorpaySignature;
        delete copy.processedWebhookEventIds;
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
                const av = a[field] ? new Date(a[field]).getTime() : 0;
                const bv = b[field] ? new Date(b[field]).getTime() : 0;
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

jest.mock("../src/models/Payment", () => ({
    ...jest.requireActual("../src/models/Payment"),
    Payment: {
        create: async (data) => {
            const now = new Date();
            const doc = {
                _id: mockNewOid(),
                status: "created",
                verifiedAt: null,
                subscriptionExpiresAt: null,
                failureReason: "",
                processedWebhookEventIds: [],
                lastWebhookEvent: "",
                lastWebhookAt: null,
                ...data,
                createdAt: now,
                updatedAt: now
            };
            mockStore.payments.set(String(doc._id), doc);
            return mockWrap(doc);
        },
        find: (q) => mockMakeQuery(mockStore.payments, false, q),
        findOne: (q) => mockMakeQuery(mockStore.payments, true, q)
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const { resetRazorpayClient } = require("../src/config/razorpay");
const { requirePremium } = require("../src/middleware/requirePremium");
const { getUserSubscription } = require("../src/services/payment.service");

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

function signCheckout(orderId, paymentId, secret = TEST_KEY_SECRET) {
    return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

function signWebhook(rawJsonString, secret = TEST_WEBHOOK_SECRET) {
    return crypto.createHmac("sha256", secret).update(Buffer.from(rawJsonString, "utf8")).digest("hex");
}

describe("Razorpay Test Mode Payments & Subscriptions", () => {
    let candA;
    let candB;
    let recruiter;
    let tokenA;
    let tokenB;
    let tokenRec;

    beforeEach(() => {
        Object.values(mockStore).forEach((m) => m.clear());
        mockOrdersCreate.mockReset();
        resetRazorpayClient();

        process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
        process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
        process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

        const org = { _id: mockNewOid(), name: "Acme", slug: "acme", status: "active" };
        mockStore.orgs.set(String(org._id), org);

        candA = makeUser("candidate", "alice@example.com", "Alice Candidate");
        candB = makeUser("candidate", "bob@example.com", "Bob Candidate");
        recruiter = makeUser("recruiter", "rec@acme.com", "Recruiter User", org._id);

        tokenA = signAccessToken(candA);
        tokenB = signAccessToken(candB);
        tokenRec = signAccessToken(recruiter);
    });

    afterEach(() => {
        delete process.env.RAZORPAY_KEY_ID;
        delete process.env.RAZORPAY_KEY_SECRET;
        delete process.env.RAZORPAY_WEBHOOK_SECRET;
    });

    test("enforces authentication (401) and candidate-only RBAC (403)", async () => {
        expect((await request(app).get("/api/v1/payments/plans")).status).toBe(401);
        expect(
            (await request(app).post("/api/v1/payments/create-order").send({ planId: "premium_monthly" })).status
        ).toBe(401);
        expect(
            (
                await request(app)
                    .post("/api/v1/payments/create-order")
                    .set("Authorization", `Bearer ${tokenRec}`)
                    .send({ planId: "premium_monthly" })
            ).status
        ).toBe(403);
    });

    test("creates INR paise order on backend, rejects invalid plans and client-supplied amounts, and never exposes key secret", async () => {
        mockOrdersCreate.mockResolvedValue({ id: "order_test_001", amount: 19900, currency: "INR" });

        // Rejects non-purchasable or invalid plan
        expect(
            (
                await request(app)
                    .post("/api/v1/payments/create-order")
                    .set("Authorization", `Bearer ${tokenA}`)
                    .send({ planId: "free" })
            ).status
        ).toBe(400);

        // Rejects client-supplied amount injection
        expect(
            (
                await request(app)
                    .post("/api/v1/payments/create-order")
                    .set("Authorization", `Bearer ${tokenA}`)
                    .send({ planId: "premium_monthly", amount: 100 })
            ).status
        ).toBe(400);

        const res = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" });

        expect(res.status).toBe(201);
        expect(mockOrdersCreate).toHaveBeenCalledWith(
            expect.objectContaining({
                amount: 19900,
                currency: "INR"
            })
        );
        expect(res.body.data.orderId).toBe("order_test_001");
        expect(res.body.data.amount).toBe(19900);
        expect(res.body.data.currency).toBe("INR");
        expect(res.body.data.keyId).toBe(TEST_KEY_ID);
        expect(JSON.stringify(res.body)).not.toContain(TEST_KEY_SECRET);
        expect(JSON.stringify(res.body)).not.toContain(TEST_WEBHOOK_SECRET);
    });

    test("rejects incorrect signature, activates Premium on valid signature, handles duplicates idempotently, and blocks cross-user orders", async () => {
        mockOrdersCreate.mockResolvedValue({ id: "order_test_002", amount: 19900, currency: "INR" });

        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" })
            .expect(201);

        // Cross-user verification rejected (404)
        const crossUser = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenB}`)
            .send({
                razorpay_order_id: "order_test_002",
                razorpay_payment_id: "pay_test_002",
                razorpay_signature: signCheckout("order_test_002", "pay_test_002")
            });
        expect(crossUser.status).toBe(404);

        // Incorrect signature rejected (400) and does NOT activate Premium
        const badSig = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                razorpay_order_id: "order_test_002",
                razorpay_payment_id: "pay_test_bad",
                razorpay_signature: "0".repeat(64)
            });
        expect(badSig.status).toBe(400);
        expect(badSig.body.error.code).toBe("INVALID_PAYMENT_SIGNATURE");
        expect((await getUserSubscription(candA._id)).isPremium).toBe(false);

        // Valid signature activates Premium
        const validSig = signCheckout("order_test_002", "pay_test_002");
        const okVerify = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                razorpay_order_id: "order_test_002",
                razorpay_payment_id: "pay_test_002",
                razorpay_signature: validSig
            });
        expect(okVerify.status).toBe(200);
        expect(okVerify.body.data.alreadyProcessed).toBe(false);
        expect(okVerify.body.data.subscription.isPremium).toBe(true);
        expect(okVerify.body.data.subscription.planId).toBe("premium_monthly");
        expect(JSON.stringify(okVerify.body)).not.toContain(validSig);
        const firstExpiry = okVerify.body.data.payment.subscriptionExpiresAt;

        // Duplicate verification with same paymentId is idempotent (expiry unchanged)
        const dupVerify = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                razorpay_order_id: "order_test_002",
                razorpay_payment_id: "pay_test_002",
                razorpay_signature: validSig
            });
        expect(dupVerify.status).toBe(200);
        expect(dupVerify.body.data.alreadyProcessed).toBe(true);
        expect(dupVerify.body.data.payment.subscriptionExpiresAt).toBe(firstExpiry);

        // Different paymentId on already-verified order returns 409
        const diffPayment = await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                razorpay_order_id: "order_test_002",
                razorpay_payment_id: "pay_test_other",
                razorpay_signature: signCheckout("order_test_002", "pay_test_other")
            });
        expect(diffPayment.status).toBe(409);
    });

    test("handles failed checkout, expired Premium reversion, and requirePremium middleware", async () => {
        mockOrdersCreate.mockResolvedValue({ id: "order_test_fail", amount: 19900, currency: "INR" });
        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" });

        const failRes = await request(app)
            .post("/api/v1/payments/failure")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ razorpay_order_id: "order_test_fail", reason: "User closed checkout" });
        expect(failRes.status).toBe(200);
        expect(failRes.body.data.payment.status).toBe("failed");

        // Free user blocked by requirePremium middleware
        const nextFree = jest.fn();
        await requirePremium({ user: candA }, {}, nextFree);
        expect(nextFree.mock.calls[0][0].code).toBe("PREMIUM_REQUIRED");

        // Expired Premium record automatically reverts to free
        const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
        mockStore.payments.set("expired_1", {
            _id: mockNewOid(),
            userId: candB._id,
            planId: "premium_monthly",
            amount: 19900,
            currency: "INR",
            razorpayOrderId: "order_expired",
            razorpayPaymentId: "pay_expired",
            status: "verified",
            verifiedAt: pastDate,
            subscriptionExpiresAt: pastDate,
            createdAt: pastDate,
            updatedAt: pastDate
        });
        const expiredSub = await getUserSubscription(candB._id);
        expect(expiredSub.isPremium).toBe(false);
        expect(expiredSub.status).toBe("expired");
        expect(expiredSub.planId).toBe("free");

        const nextExpired = jest.fn();
        await requirePremium({ user: candB }, {}, nextExpired);
        expect(nextExpired.mock.calls[0][0].code).toBe("PREMIUM_REQUIRED");

        // Active Premium user passes requirePremium
        const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
        mockStore.payments.set("active_1", {
            _id: mockNewOid(),
            userId: candA._id,
            planId: "premium_monthly",
            amount: 19900,
            currency: "INR",
            razorpayOrderId: "order_active",
            razorpayPaymentId: "pay_active",
            status: "captured",
            verifiedAt: new Date(),
            subscriptionExpiresAt: futureDate,
            createdAt: new Date(),
            updatedAt: new Date()
        });
        const nextActive = jest.fn();
        await requirePremium({ user: candA }, {}, nextActive);
        expect(nextActive).toHaveBeenCalledWith();
    });

    test("verifies raw-body webhook signatures, validates amount/currency, and handles duplicate events idempotently", async () => {
        mockOrdersCreate.mockResolvedValue({ id: "order_wh_001", amount: 19900, currency: "INR" });
        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" });

        const capturedBody = JSON.stringify({
            event: "payment.captured",
            payload: {
                payment: {
                    entity: {
                        id: "pay_wh_001",
                        order_id: "order_wh_001",
                        amount: 19900,
                        currency: "INR"
                    }
                }
            }
        });

        // Invalid signature rejected (400)
        const badWh = await request(app)
            .post("/api/v1/payments/webhook")
            .set("Content-Type", "application/json")
            .set("x-razorpay-signature", "deadbeef".repeat(8))
            .send(capturedBody);
        expect(badWh.status).toBe(400);
        expect((await getUserSubscription(candA._id)).isPremium).toBe(false);

        // Mismatched amount ignored without activating Premium
        const mismatchBody = JSON.stringify({
            event: "payment.captured",
            payload: {
                payment: {
                    entity: {
                        id: "pay_wh_mismatch",
                        order_id: "order_wh_001",
                        amount: 100,
                        currency: "INR"
                    }
                }
            }
        });
        const mismatchRes = await request(app)
            .post("/api/v1/payments/webhook")
            .set("Content-Type", "application/json")
            .set("x-razorpay-event-id", "evt_mismatch_1")
            .set("x-razorpay-signature", signWebhook(mismatchBody))
            .send(mismatchBody);
        expect(mismatchRes.status).toBe(200);
        expect(mismatchRes.body.data.ignored).toBe(true);
        expect((await getUserSubscription(candA._id)).isPremium).toBe(false);

        // Valid captured webhook activates Premium
        const okWh = await request(app)
            .post("/api/v1/payments/webhook")
            .set("Content-Type", "application/json")
            .set("x-razorpay-event-id", "evt_cap_001")
            .set("x-razorpay-signature", signWebhook(capturedBody))
            .send(capturedBody);
        expect(okWh.status).toBe(200);
        expect(okWh.body.data.status).toBe("captured");
        expect((await getUserSubscription(candA._id)).isPremium).toBe(true);

        // Duplicate webhook event is safely skipped
        const dupWh = await request(app)
            .post("/api/v1/payments/webhook")
            .set("Content-Type", "application/json")
            .set("x-razorpay-event-id", "evt_cap_001")
            .set("x-razorpay-signature", signWebhook(capturedBody))
            .send(capturedBody);
        expect(dupWh.status).toBe(200);
        expect(dupWh.body.data.duplicate).toBe(true);

        // Stale payment.failed webhook never downgrades an already-captured payment
        const failedBody = JSON.stringify({
            event: "payment.failed",
            payload: {
                payment: {
                    entity: {
                        id: "pay_wh_001",
                        order_id: "order_wh_001",
                        error_description: "Delayed bank failure"
                    }
                }
            }
        });
        const staleFail = await request(app)
            .post("/api/v1/payments/webhook")
            .set("Content-Type", "application/json")
            .set("x-razorpay-event-id", "evt_fail_stale")
            .set("x-razorpay-signature", signWebhook(failedBody))
            .send(failedBody);
        expect(staleFail.status).toBe(200);
        expect((await getUserSubscription(candA._id)).isPremium).toBe(true);
    });

    test("returns isolated payment history including both verified and failed records without leaking secrets or another user's payments", async () => {
        mockOrdersCreate
            .mockResolvedValueOnce({ id: "order_hist_ok", amount: 19900, currency: "INR" })
            .mockResolvedValueOnce({ id: "order_hist_fail", amount: 19900, currency: "INR" })
            .mockResolvedValueOnce({ id: "order_hist_other", amount: 19900, currency: "INR" });

        // Successful verified payment for Candidate A
        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" })
            .expect(201);
        await request(app)
            .post("/api/v1/payments/verify")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({
                razorpay_order_id: "order_hist_ok",
                razorpay_payment_id: "pay_hist_ok",
                razorpay_signature: signCheckout("order_hist_ok", "pay_hist_ok")
            })
            .expect(200);

        // Failed payment for Candidate A
        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" })
            .expect(201);
        await request(app)
            .post("/api/v1/payments/failure")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ razorpay_order_id: "order_hist_fail", reason: "Card declined" })
            .expect(200);

        // Separate payment for Candidate B (must not appear in Candidate A's history)
        await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenB}`)
            .send({ planId: "premium_monthly" })
            .expect(201);

        const histA = await request(app)
            .get("/api/v1/payments/plans")
            .set("Authorization", `Bearer ${tokenA}`);

        expect(histA.status).toBe(200);
        expect(histA.body.data.subscription.isPremium).toBe(true);
        const statuses = histA.body.data.payments.map((p) => p.status).sort();
        expect(statuses).toEqual(["failed", "verified"]);
        const serialized = JSON.stringify(histA.body);
        expect(serialized).toContain("order_hist_ok");
        expect(serialized).toContain("order_hist_fail");
        expect(serialized).toContain("Card declined");
        expect(serialized).not.toContain("order_hist_other");
        expect(serialized).not.toContain("razorpaySignature");
        expect(serialized).not.toContain("processedWebhookEventIds");

        // Candidate B's history only contains Candidate B's pending order and stays Free
        const histB = await request(app)
            .get("/api/v1/payments/plans")
            .set("Authorization", `Bearer ${tokenB}`);
        expect(histB.body.data.subscription.isPremium).toBe(false);
        expect(histB.body.data.payments).toHaveLength(1);
        expect(histB.body.data.payments[0].razorpayOrderId).toBe("order_hist_other");
    });

    test("blocks live Razorpay keys (rzp_live_) in demo mode while preserving verified history", async () => {
        process.env.RAZORPAY_KEY_ID = "rzp_live_shouldBeBlocked123";
        process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
        resetRazorpayClient();

        const plansRes = await request(app)
            .get("/api/v1/payments/plans")
            .set("Authorization", `Bearer ${tokenA}`);
        expect(plansRes.status).toBe(200);
        expect(plansRes.body.data.razorpayConfigured).toBe(false);
        expect(plansRes.body.data.testMode).toBe(false);
        expect(plansRes.body.data.liveModeBlocked).toBe(true);

        const orderRes = await request(app)
            .post("/api/v1/payments/create-order")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ planId: "premium_monthly" });
        expect(orderRes.status).toBe(503);
        expect(orderRes.body.error.code).toBe("RAZORPAY_LIVE_MODE_DISABLED");
    });
});
