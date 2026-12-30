const crypto = require("crypto");
const { Payment, ACTIVE_PREMIUM_STATUSES } = require("../models/Payment");
const { DiscountCoupon } = require("../models/DiscountCoupon");
const { getPlanById, listPublicPlans } = require("../config/plans");
const { calculateDiscountAmounts } = require("../config/assessmentCatalog");
const {
    getRazorpayCredentials,
    getRazorpayClient,
    isRazorpayConfigured,
    isTestModeConfigured,
    isWebhookConfigured
} = require("../config/razorpay");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

function safeHexEqual(expectedHex, receivedHex) {
    if (typeof expectedHex !== "string" || typeof receivedHex !== "string") return false;
    const expected = Buffer.from(expectedHex.toLowerCase(), "utf8");
    const received = Buffer.from(receivedHex.trim().toLowerCase(), "utf8");
    if (expected.length !== received.length) return false;
    return crypto.timingSafeEqual(expected, received);
}

function verifyCheckoutSignature({ orderId, paymentId, signature }) {
    const { keySecret } = getRazorpayCredentials();
    if (!keySecret) return false;

    const expected = crypto
        .createHmac("sha256", keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

    return safeHexEqual(expected, signature);
}

function verifyWebhookSignature(rawBody, signatureHeader) {
    const { webhookSecret } = getRazorpayCredentials();
    if (!webhookSecret || !Buffer.isBuffer(rawBody) || !signatureHeader) return false;

    const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

    return safeHexEqual(expected, String(signatureHeader));
}

function computeNextExpiryDate(durationDays, currentActiveExpiry = null) {
    const nowMs = Date.now();
    const baseMs =
        currentActiveExpiry && new Date(currentActiveExpiry).getTime() > nowMs
            ? new Date(currentActiveExpiry).getTime()
            : nowMs;
    return new Date(baseMs + durationDays * 24 * 60 * 60 * 1000);
}

/**
 * Computes authoritative subscription status strictly from verified MongoDB Payment records.
 * Expired Premium subscriptions automatically revert to FREE.
 */
async function getUserSubscription(userId) {
    const now = new Date();
    const payments = await Payment.find({ userId })
        .sort({ subscriptionExpiresAt: -1, createdAt: -1 })
        .limit(20)
        .lean();

    const activePayment = payments.find(
        (p) =>
            ACTIVE_PREMIUM_STATUSES.includes(p.status) &&
            p.subscriptionExpiresAt &&
            new Date(p.subscriptionExpiresAt).getTime() > now.getTime()
    );

    if (activePayment) {
        const plan = getPlanById(activePayment.planId) || getPlanById("premium_monthly");
        return {
            planId: plan ? plan.id : "premium_monthly",
            planName: plan ? plan.name : "Premium",
            isPremium: true,
            status: "active",
            expiresAt: activePayment.subscriptionExpiresAt,
            features: plan ? plan.features : []
        };
    }

    const hadExpiredPremium = payments.some(
        (p) =>
            ACTIVE_PREMIUM_STATUSES.includes(p.status) &&
            p.subscriptionExpiresAt &&
            new Date(p.subscriptionExpiresAt).getTime() <= now.getTime()
    );

    const freePlan = getPlanById("free");
    return {
        planId: "free",
        planName: "Free",
        isPremium: false,
        status: hadExpiredPremium ? "expired" : "free",
        expiresAt: hadExpiredPremium
            ? payments.find((p) => ACTIVE_PREMIUM_STATUSES.includes(p.status) && p.subscriptionExpiresAt)?.subscriptionExpiresAt || null
            : null,
        features: freePlan ? freePlan.features : []
    };
}

async function getPlansAndSubscription(actor) {
    const [subscription, history] = await Promise.all([
        getUserSubscription(actor._id),
        Payment.find({ userId: actor._id })
            .sort({ createdAt: -1 })
            .limit(10)
    ]);

    return {
        plans: listPublicPlans(),
        subscription,
        payments: history.map((doc) => (typeof doc.toJSON === "function" ? doc.toJSON() : doc)),
        razorpayConfigured: isTestModeConfigured(),
        testMode: isTestModeConfigured(),
        liveModeBlocked: isRazorpayConfigured() && !isTestModeConfigured()
    };
}

const COUPON_RESERVATION_TTL_MS = 30 * 60 * 1000;

async function releaseCouponReservation(couponCode, orderId) {
    if (!couponCode || !orderId) return;
    await DiscountCoupon.updateOne(
        { code: couponCode, status: "reserved", reservedOrderId: orderId },
        { $set: { status: "active", reservedOrderId: null, reservedAt: null } }
    ).catch(() => {});
}

async function createOrder(actor, { planId, couponCode }) {
    const plan = getPlanById(planId);
    if (!plan || !plan.isPurchasable) {
        throw AppError.badRequest(
            "Selected subscription plan is invalid or not purchasable",
            undefined,
            "INVALID_PLAN"
        );
    }

    const razorpay = getRazorpayClient();
    const { keyId } = getRazorpayCredentials();
    if (!razorpay || !keyId) {
        throw AppError.serviceUnavailable(
            "Razorpay Test Mode credentials are not configured in the server environment.",
            "RAZORPAY_NOT_CONFIGURED"
        );
    }

    if (!keyId.startsWith("rzp_test_")) {
        throw AppError.serviceUnavailable(
            "Live Razorpay payments are disabled in this demo project. Please configure Razorpay Test Mode keys (rzp_test_).",
            "RAZORPAY_LIVE_MODE_DISABLED"
        );
    }

    // Strict server-side merit coupon validation & atomic reservation (never trust client discount/amount!)
    let originalAmount = plan.amountPaise;
    let discountAmount = 0;
    let payableAmount = plan.amountPaise;
    let appliedCoupon = null;

    if (couponCode) {
        const normalizedCode = String(couponCode).trim().toUpperCase();
        const now = new Date();
        const staleBefore = new Date(now.getTime() - COUPON_RESERVATION_TTL_MS);

        // Release stale abandoned reservation owned by this candidate
        await DiscountCoupon.updateOne(
            {
                code: normalizedCode,
                candidateId: actor._id,
                status: "reserved",
                reservedAt: { $lte: staleBefore }
            },
            { $set: { status: "active", reservedOrderId: null, reservedAt: null } }
        );

        const existingCoupon = await DiscountCoupon.findOne({ code: normalizedCode });
        if (!existingCoupon || String(existingCoupon.candidateId) !== String(actor._id)) {
            throw AppError.badRequest("Invalid coupon code for your account.", undefined, "INVALID_COUPON");
        }
        if (existingCoupon.planId !== plan.id) {
            throw AppError.badRequest("This coupon does not apply to the selected plan.", undefined, "COUPON_PLAN_MISMATCH");
        }
        if (existingCoupon.status === "redeemed") {
            throw AppError.conflict("This coupon has already been redeemed.", "COUPON_ALREADY_REDEEMED");
        }
        if (existingCoupon.status === "reserved") {
            throw AppError.conflict("This coupon is currently reserved for an active checkout.", "COUPON_RESERVED");
        }
        if (existingCoupon.status === "expired" || new Date(existingCoupon.expiresAt).getTime() <= now.getTime()) {
            throw AppError.badRequest("This coupon has expired.", undefined, "COUPON_EXPIRED");
        }

        const amounts = calculateDiscountAmounts(plan.amountPaise, existingCoupon.discountPercentage);
        originalAmount = amounts.originalAmountPaise;
        discountAmount = amounts.discountAmountPaise;
        payableAmount = amounts.discountedAmountPaise;
        appliedCoupon = existingCoupon;
    }

    // Build a concise receipt (Razorpay max 40 chars)
    const shortUser = String(actor._id).slice(-8);
    const receipt = `tiq_${shortUser}_${Date.now()}`.slice(0, 40);

    let order;
    try {
        order = await razorpay.orders.create({
            amount: payableAmount,
            currency: plan.currency,
            receipt,
            notes: {
                planId: plan.id,
                userId: String(actor._id),
                ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {})
            }
        });
    } catch (err) {
        logger.error("Failed to create Razorpay order", {
            planId: plan.id,
            statusCode: err?.statusCode || null,
            code: err?.error?.code || null
        });
        throw new AppError(
            "Unable to initialize payment order right now. Please try again.",
            502,
            "RAZORPAY_ORDER_FAILED"
        );
    }

    if (appliedCoupon) {
        const reserved = await DiscountCoupon.findOneAndUpdate(
            { _id: appliedCoupon._id, candidateId: actor._id, status: "active" },
            { $set: { status: "reserved", reservedOrderId: order.id, reservedAt: new Date() } },
            { returnDocument: "after" }
        );
        if (!reserved) {
            throw AppError.conflict("This coupon is no longer available.", "COUPON_UNAVAILABLE");
        }
    }

    await Payment.create({
        userId: actor._id,
        planId: plan.id,
        originalAmount,
        discountAmount,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        amount: payableAmount,
        currency: plan.currency,
        razorpayOrderId: order.id,
        status: "created"
    });

    // Return only the non-secret fields required to open Razorpay Checkout
    return {
        orderId: order.id,
        amount: payableAmount,
        originalAmount,
        discountAmount,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        currency: plan.currency,
        keyId,
        plan: {
            id: plan.id,
            name: plan.name,
            priceInr: plan.priceInr,
            durationDays: plan.durationDays
        }
    };
}

async function verifyPayment(actor, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    if (!isRazorpayConfigured()) {
        throw AppError.serviceUnavailable(
            "Razorpay Test Mode credentials are not configured on the server.",
            "RAZORPAY_NOT_CONFIGURED"
        );
    }

    const payment = await Payment.findOne({
        razorpayOrderId: razorpay_order_id,
        userId: actor._id
    }).select("+razorpaySignature");

    if (!payment) {
        throw AppError.notFound("Payment order not found", "PAYMENT_ORDER_NOT_FOUND");
    }

    // Idempotent handling for already-verified payments
    if (ACTIVE_PREMIUM_STATUSES.includes(payment.status)) {
        if (payment.razorpayPaymentId && payment.razorpayPaymentId === razorpay_payment_id) {
            const subscription = await getUserSubscription(actor._id);
            return {
                alreadyProcessed: true,
                payment: typeof payment.toJSON === "function" ? payment.toJSON() : payment,
                subscription
            };
        }
        throw AppError.conflict(
            "This order has already been verified with a different payment.",
            "ORDER_ALREADY_VERIFIED"
        );
    }

    const isValid = verifyCheckoutSignature({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature
    });

    if (!isValid) {
        payment.status = "failed";
        payment.failureReason = "Payment signature verification failed";
        await payment.save();
        if (payment.couponCode) {
            await releaseCouponReservation(payment.couponCode, payment.razorpayOrderId);
        }
        logger.warn("Razorpay payment signature verification failed", {
            orderId: razorpay_order_id,
            userId: String(actor._id)
        });
        throw AppError.badRequest(
            "Payment verification failed due to an invalid signature.",
            undefined,
            "INVALID_PAYMENT_SIGNATURE"
        );
    }

    const plan = getPlanById(payment.planId);
    const durationDays = plan?.durationDays || 30;
    const currentSub = await getUserSubscription(actor._id);
    const expiresAt = computeNextExpiryDate(
        durationDays,
        currentSub.isPremium ? currentSub.expiresAt : null
    );

    payment.razorpayPaymentId = razorpay_payment_id;
    payment.razorpaySignature = razorpay_signature;
    payment.status = "verified";
    payment.verifiedAt = new Date();
    payment.subscriptionExpiresAt = expiresAt;
    payment.failureReason = "";

    try {
        await payment.save();
    } catch (err) {
        if (err && err.code === 11000) {
            throw AppError.conflict(
                "This payment transaction has already been processed.",
                "DUPLICATE_PAYMENT"
            );
        }
        throw err;
    }

    if (payment.couponCode) {
        await DiscountCoupon.updateOne(
            { code: payment.couponCode, candidateId: actor._id, reservedOrderId: payment.razorpayOrderId },
            { $set: { status: "redeemed", redeemedPaymentId: payment._id, redeemedAt: new Date() } }
        ).catch(() => {});
    }

    const subscription = await getUserSubscription(actor._id);
    return {
        alreadyProcessed: false,
        payment: typeof payment.toJSON === "function" ? payment.toJSON() : payment,
        subscription
    };
}

async function recordCheckoutFailure(actor, { razorpay_order_id, reason = "" }) {
    const payment = await Payment.findOne({
        razorpayOrderId: razorpay_order_id,
        userId: actor._id
    });

    if (!payment) {
        throw AppError.notFound("Payment order not found", "PAYMENT_ORDER_NOT_FOUND");
    }

    // Never overwrite a verified or captured payment with a failed status
    if (ACTIVE_PREMIUM_STATUSES.includes(payment.status)) {
        return {
            payment: typeof payment.toJSON === "function" ? payment.toJSON() : payment
        };
    }

    payment.status = "failed";
    payment.failureReason = reason || "Payment was cancelled or failed during checkout";
    await payment.save();
    if (payment.couponCode) {
        await releaseCouponReservation(payment.couponCode, payment.razorpayOrderId);
    }

    return {
        payment: typeof payment.toJSON === "function" ? payment.toJSON() : payment
    };
}

/**
 * Verifies raw-body HMAC-SHA256 webhook signature and handles Razorpay payment lifecycle
 * events idempotently (`payment.captured`, `payment.failed`).
 */
async function handleWebhook(rawBody, headers = {}) {
    if (!isWebhookConfigured()) {
        throw AppError.serviceUnavailable(
            "Razorpay webhook secret is not configured on the server.",
            "RAZORPAY_WEBHOOK_NOT_CONFIGURED"
        );
    }

    const signature = headers["x-razorpay-signature"];
    if (!signature || !verifyWebhookSignature(rawBody, signature)) {
        logger.warn("Rejected Razorpay webhook with invalid signature");
        throw AppError.badRequest("Invalid webhook signature", undefined, "INVALID_WEBHOOK_SIGNATURE");
    }

    let payload;
    try {
        payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
        throw AppError.badRequest("Invalid webhook JSON payload", undefined, "INVALID_JSON");
    }

    const eventType = String(payload?.event || "");
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;
    const eventId = String(headers["x-razorpay-event-id"] || `${eventType}:${paymentId || orderId || "unknown"}`);

    if (!orderId) {
        return { received: true, ignored: true, reason: "missing_order_id" };
    }

    const payment = await Payment.findOne({ razorpayOrderId: orderId }).select(
        "+processedWebhookEventIds"
    );
    if (!payment) {
        logger.info("Razorpay webhook received for unknown order", { eventType, orderId });
        return { received: true, ignored: true, reason: "order_not_found" };
    }

    const seenEvents = Array.isArray(payment.processedWebhookEventIds)
        ? payment.processedWebhookEventIds
        : [];
    if (seenEvents.includes(eventId)) {
        return { received: true, duplicate: true, eventType };
    }

    if (eventType === "payment.captured") {
        // Confirm captured amount and currency match the server-created order
        if (
            paymentEntity.amount !== payment.amount ||
            String(paymentEntity.currency || "").toUpperCase() !== payment.currency
        ) {
            logger.warn("Razorpay webhook amount/currency mismatch", {
                orderId,
                expectedAmount: payment.amount,
                receivedAmount: paymentEntity.amount
            });
            payment.processedWebhookEventIds = [...seenEvents, eventId];
            payment.lastWebhookEvent = eventType;
            payment.lastWebhookAt = new Date();
            await payment.save();
            return { received: true, ignored: true, reason: "amount_currency_mismatch" };
        }

        const wasAlreadyActive = ACTIVE_PREMIUM_STATUSES.includes(payment.status);
        payment.status = "captured";
        if (paymentId) payment.razorpayPaymentId = paymentId;
        if (!payment.verifiedAt) payment.verifiedAt = new Date();
        if (!wasAlreadyActive || !payment.subscriptionExpiresAt) {
            const plan = getPlanById(payment.planId);
            const currentSub = await getUserSubscription(payment.userId);
            payment.subscriptionExpiresAt = computeNextExpiryDate(
                plan?.durationDays || 30,
                currentSub.isPremium ? currentSub.expiresAt : null
            );
        }
        payment.failureReason = "";
    } else if (eventType === "payment.failed") {
        if (!ACTIVE_PREMIUM_STATUSES.includes(payment.status)) {
            payment.status = "failed";
            payment.failureReason = String(
                paymentEntity.error_description || "Payment failed at Razorpay"
            ).slice(0, 300);
        }
    }

    payment.processedWebhookEventIds = [...seenEvents, eventId];
    payment.lastWebhookEvent = eventType;
    payment.lastWebhookAt = new Date();
    await payment.save();

    return {
        received: true,
        duplicate: false,
        eventType,
        status: payment.status
    };
}

module.exports = {
    verifyCheckoutSignature,
    verifyWebhookSignature,
    getUserSubscription,
    getPlansAndSubscription,
    createOrder,
    verifyPayment,
    recordCheckoutFailure,
    handleWebhook
};
