const { User } = require("../models/User");
const { Organization } = require("../models/Organization");
const { Job } = require("../models/Job");
const { Application } = require("../models/Application");
const { Payment, ACTIVE_PREMIUM_STATUSES } = require("../models/Payment");
const { Refund } = require("../models/Refund");
const { Invoice } = require("../models/Invoice");
const { Expense } = require("../models/Expense");
const { UsageEvent } = require("../models/UsageEvent");
const { AuditLog } = require("../models/AuditLog");
const { listPublicPlans } = require("../config/plans");
const { revokeAllUserSessions } = require("./auth.service");
const { recordAuditLog } = require("./auditLog.service");
const { parsePagination } = require("../utils/pagination");
const AppError = require("../utils/AppError");

function isTestPayment(payment) {
    if (!payment) return true;
    // Legacy documents created before isTestMode/environment existed are strictly TEST MODE.
    return payment.environment !== "live" && payment.isTestMode !== false;
}

function monthKeyFromDate(date) {
    const d = new Date(date || Date.now());
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getOrgFuturePlans() {
    return [
        {
            id: "org_free",
            name: "Starter (Free)",
            priceInr: 0,
            status: "planned_foundation",
            limits: { activeJobs: 5, recruiterSeats: 3, advancedAnalytics: false }
        },
        {
            id: "org_pro",
            name: "Growth Pro",
            priceInr: null,
            status: "not_enforced",
            limits: { activeJobs: 25, recruiterSeats: 10, advancedAnalytics: true }
        },
        {
            id: "org_business",
            name: "Business",
            priceInr: null,
            status: "not_enforced",
            limits: { activeJobs: null, recruiterSeats: null, advancedAnalytics: true }
        }
    ];
}

async function getOverview() {
    const now = new Date();
    const [
        users,
        organizations,
        jobsCount,
        publishedJobsCount,
        applicationsCount,
        payments,
        refunds,
        expenses,
        usageEvents
    ] = await Promise.all([
        User.find({}).select("role status createdAt").lean(),
        Organization.find({}).select("status verificationStatus createdAt").lean(),
        Job.countDocuments({}),
        Job.countDocuments({ status: "published" }),
        Application.countDocuments({}),
        Payment.find({}).select("userId organizationId billingScope amount refundedAmount gatewayFeePaise status isTestMode environment subscriptionExpiresAt planId createdAt").lean(),
        Refund.find({}).select("amountPaise isTestMode status createdAt").lean(),
        Expense.find({}).select("amountPaise category periodMonth isEstimated").lean(),
        UsageEvent.find({}).select("service units estimatedCostPaise status periodMonth").lean()
    ]);

    const roleCounts = { super_admin: 0, admin: 0, recruiter: 0, candidate: 0 };
    let activeCandidates = 0;
    let activeRecruiters = 0;
    for (const u of users) {
        if (roleCounts[u.role] !== undefined) roleCounts[u.role] += 1;
        if (u.role === "candidate" && u.status === "active") activeCandidates += 1;
        if ((u.role === "recruiter" || u.role === "admin") && u.status === "active") activeRecruiters += 1;
    }

    const activeOrganizations = organizations.filter((o) => o.status === "active").length;
    const verifiedOrganizations = organizations.filter((o) => o.verificationStatus === "verified").length;

    let liveRevenuePaise = 0;
    let testTransactionPaise = 0;
    let candidateLivePaise = 0;
    let orgLivePaise = 0;
    let candidateTestPaise = 0;
    let orgTestPaise = 0;
    let gatewayFeesPaise = 0;
    let hasGatewayFeeData = false;
    let successCount = 0;
    let failedCount = 0;

    const activeCandidateSubUsers = new Set();
    const activeOrgSubIds = new Set();
    const monthlyMap = new Map();

    const touchMonth = (mk) => {
        if (!mk) return null;
        if (!monthlyMap.has(mk)) {
            monthlyMap.set(mk, { month: mk, liveRevenueInr: 0, testValueInr: 0, expensesInr: 0 });
        }
        return monthlyMap.get(mk);
    };

    for (const p of payments) {
        const test = isTestPayment(p);
        const isPaid = ACTIVE_PREMIUM_STATUSES.includes(p.status);
        const scope = p.billingScope === "organization" ? "organization" : "candidate";

        if (isPaid) {
            successCount += 1;
            const amount = Number(p.amount) || 0;
            const mk = monthKeyFromDate(p.createdAt);
            const bucket = touchMonth(mk);

            if (test) {
                testTransactionPaise += amount;
                if (scope === "organization") orgTestPaise += amount;
                else candidateTestPaise += amount;
                if (bucket) bucket.testValueInr = Number((bucket.testValueInr + amount / 100).toFixed(2));
            } else {
                liveRevenuePaise += amount;
                if (scope === "organization") orgLivePaise += amount;
                else candidateLivePaise += amount;
                if (bucket) bucket.liveRevenueInr = Number((bucket.liveRevenueInr + amount / 100).toFixed(2));
            }

            if (typeof p.gatewayFeePaise === "number") {
                gatewayFeesPaise += p.gatewayFeePaise;
                hasGatewayFeeData = true;
            }

            if (p.subscriptionExpiresAt && new Date(p.subscriptionExpiresAt).getTime() > now.getTime()) {
                if (scope === "organization" && p.organizationId) {
                    activeOrgSubIds.add(String(p.organizationId));
                } else {
                    activeCandidateSubUsers.add(String(p.userId));
                }
            }
        } else if (p.status === "failed") {
            failedCount += 1;
        }
    }

    let liveRefundsPaise = 0;
    let testRefundsPaise = 0;
    for (const r of refunds) {
        const amt = Number(r.amountPaise) || 0;
        if (r.isTestMode !== false) testRefundsPaise += amt;
        else liveRefundsPaise += amt;
    }

    let totalExpensesPaise = 0;
    const expenseByCategory = {};
    for (const e of expenses) {
        const amt = Number(e.amountPaise) || 0;
        totalExpensesPaise += amt;
        expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + amt;
        const bucket = touchMonth(e.periodMonth);
        if (bucket) bucket.expensesInr = Number((bucket.expensesInr + amt / 100).toFixed(2));
    }

    const usageSummary = {
        geminiCalls: 0,
        mlCalls: 0,
        storageOps: 0,
        youtubeCalls: 0
    };
    for (const ev of usageEvents) {
        if (ev.service === "gemini_api") usageSummary.geminiCalls += ev.units || 0;
        else if (ev.service === "ml_service") usageSummary.mlCalls += ev.units || 0;
        else if (ev.service === "storage") usageSummary.storageOps += ev.units || 0;
        else if (ev.service === "youtube_api") usageSummary.youtubeCalls += ev.units || 0;
    }

    const paymentAttempts = successCount + failedCount;
    const monthlyTrend = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

    const activeCandSubs = activeCandidateSubUsers.size;
    const activeOrgSubs = activeOrgSubIds.size;
    const totalCandidates = roleCounts.candidate;

    return {
        environmentNotice: "Razorpay is strictly in TEST MODE. Test/simulated transactions are excluded from verified live revenue and profit calculations.",
        financial: {
            verifiedLiveRevenueInr: Number((liveRevenuePaise / 100).toFixed(2)),
            testModeTransactionValueInr: Number((testTransactionPaise / 100).toFixed(2)),
            verifiedLiveRefundsInr: Number((liveRefundsPaise / 100).toFixed(2)),
            testModeRefundsInr: Number((testRefundsPaise / 100).toFixed(2)),
            estimatedExpensesInr: Number((totalExpensesPaise / 100).toFixed(2)),
            gatewayFeesInr: hasGatewayFeeData ? Number((gatewayFeesPaise / 100).toFixed(2)) : null,
            // Operating result uses ONLY real verified live revenue minus recorded expenses (never test money).
            estimatedOperatingResultInr: Number(((liveRevenuePaise - liveRefundsPaise - totalExpensesPaise) / 100).toFixed(2)),
            monthlyRecurringRevenueInr: 0, // No recurring live billing enabled yet (test mode one-time only)
            activeCandidateSubscriptions: activeCandSubs,
            activeOrganizationSubscriptions: activeOrgSubs,
            paymentSuccessCount: successCount,
            paymentFailureCount: failedCount,
            paymentSuccessRate: paymentAttempts > 0 ? Number(((successCount / paymentAttempts) * 100).toFixed(1)) : 0,
            paymentFailureRate: paymentAttempts > 0 ? Number(((failedCount / paymentAttempts) * 100).toFixed(1)) : 0,
            revenueSplit: {
                candidateLiveInr: Number((candidateLivePaise / 100).toFixed(2)),
                organizationLiveInr: Number((orgLivePaise / 100).toFixed(2)),
                candidateTestInr: Number((candidateTestPaise / 100).toFixed(2)),
                organizationTestInr: Number((orgTestPaise / 100).toFixed(2))
            }
        },
        platform: {
            totalUsers: users.length,
            activeCandidates,
            activeRecruiters,
            totalOrganizations: organizations.length,
            activeOrganizations,
            verifiedOrganizations,
            jobsTotal: jobsCount,
            jobsPublished: publishedJobsCount,
            applicationsTotal: applicationsCount,
            candidateToJobConversion:
                totalCandidates > 0 ? Number(((applicationsCount / totalCandidates) * 100).toFixed(1)) : 0,
            freeToPremiumConversion:
                totalCandidates > 0 ? Number(((activeCandSubs / totalCandidates) * 100).toFixed(1)) : 0,
            roleCounts
        },
        usageSummary,
        expenseByCategory: Object.entries(expenseByCategory).map(([category, paise]) => ({
            category,
            amountInr: Number((paise / 100).toFixed(2))
        })),
        monthlyTrend
    };
}

async function listPayments(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.billingScope) filter.billingScope = query.billingScope;
    if (query.environment === "live") {
        filter.environment = "live";
        filter.isTestMode = false;
    } else if (query.environment === "test") {
        filter.$or = [{ isTestMode: true }, { isTestMode: { $exists: false } }, { environment: "test" }];
    }

    const [items, total] = await Promise.all([
        Payment.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("userId", "fullName email role")
            .populate("organizationId", "name slug"),
        Payment.countDocuments(filter)
    ]);

    const normalized = items.map((doc) => {
        const raw = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
        return {
            ...raw,
            isTestMode: isTestPayment(raw),
            environment: isTestPayment(raw) ? "test" : "live"
        };
    });

    return { items: normalized, page, limit, total };
}

async function listRefunds(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const [items, total] = await Promise.all([
        Refund.find({})
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("paymentId", "razorpayOrderId razorpayPaymentId amount planId status")
            .populate("userId", "fullName email")
            .populate("initiatedBy", "fullName email"),
        Refund.countDocuments({})
    ]);
    return { items, page, limit, total };
}

async function recordRefund(actor, { paymentId, amountInr, reason }, requestId = "") {
    const payment = await Payment.findById(paymentId);
    if (!payment) {
        throw AppError.notFound("Payment record not found", "PAYMENT_NOT_FOUND");
    }
    if (!ACTIVE_PREMIUM_STATUSES.includes(payment.status) && payment.status !== "refunded") {
        throw AppError.badRequest("Only verified or captured payments can have refunds recorded.");
    }

    const amountPaise = amountInr ? Math.round(amountInr * 100) : payment.amount - (payment.refundedAmount || 0);
    const remainingPaise = payment.amount - (payment.refundedAmount || 0);
    if (amountPaise <= 0 || amountPaise > remainingPaise) {
        throw AppError.badRequest(
            `Refund amount must be between ₹0.01 and ₹${(remainingPaise / 100).toFixed(2)}.`
        );
    }

    const testMode = isTestPayment(payment);
    const refund = await Refund.create({
        paymentId: payment._id,
        userId: payment.userId,
        organizationId: payment.organizationId || null,
        amountPaise,
        currency: payment.currency || "INR",
        reason,
        status: "recorded",
        isTestMode: testMode,
        initiatedBy: actor._id
    });

    payment.refundedAmount = (payment.refundedAmount || 0) + amountPaise;
    if (payment.refundedAmount >= payment.amount) {
        payment.status = "refunded";
    }
    await payment.save();

    await recordAuditLog({
        actor,
        action: "payment.refund_recorded",
        category: "refund",
        targetType: "Payment",
        targetId: payment._id,
        organizationId: payment.organizationId || null,
        requestId,
        severity: "warning",
        summary: `Recorded ${testMode ? "TEST " : ""}refund of ₹${(amountPaise / 100).toFixed(2)} for order ${payment.razorpayOrderId}`,
        metadata: { amountPaise, isTestMode: testMode, refundId: String(refund._id) }
    });

    return { refund, payment };
}

async function listInvoices(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const [items, total] = await Promise.all([
        Invoice.find({})
            .sort({ issuedAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("userId", "fullName email")
            .populate("organizationId", "name slug"),
        Invoice.countDocuments({})
    ]);
    return { items, page, limit, total };
}

async function getSubscriptionsOverview() {
    const now = new Date();
    const payments = await Payment.find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .populate("userId", "fullName email role")
        .populate("organizationId", "name slug")
        .lean();

    const subscriptions = payments.map((p) => {
        const active =
            ACTIVE_PREMIUM_STATUSES.includes(p.status) &&
            p.subscriptionExpiresAt &&
            new Date(p.subscriptionExpiresAt).getTime() > now.getTime();
        const expired =
            ACTIVE_PREMIUM_STATUSES.includes(p.status) &&
            p.subscriptionExpiresAt &&
            new Date(p.subscriptionExpiresAt).getTime() <= now.getTime();
        const derivedStatus = active
            ? "active"
            : expired
                ? "expired"
                : p.status === "refunded"
                    ? "cancelled"
                    : "pending";
        return {
            _id: p._id,
            planId: p.planId,
            billingScope: p.billingScope || "candidate",
            owner: p.billingScope === "organization" ? p.organizationId : p.userId,
            status: derivedStatus,
            paymentStatus: p.status,
            amountInr: Number(((p.amount || 0) / 100).toFixed(2)),
            isTestMode: isTestPayment(p),
            expiresAt: p.subscriptionExpiresAt,
            createdAt: p.createdAt
        };
    });

    return {
        candidatePlans: listPublicPlans(),
        organizationPlans: getOrgFuturePlans(),
        subscriptions
    };
}

async function listUsers(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = {};
    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ fullName: re }, { email: re }];
    }

    const [items, total] = await Promise.all([
        User.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("organizationId", "name slug status"),
        User.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function updateUserStatus(actor, userId, { status, reason = "" }, requestId = "") {
    if (String(actor._id) === String(userId) && status !== "active") {
        throw AppError.badRequest("You cannot suspend or deactivate your own Super Admin account.");
    }

    const user = await User.findById(userId);
    if (!user) {
        throw AppError.notFound("User not found");
    }

    const previousStatus = user.status;
    user.status = status;
    await user.save();

    if (status !== "active") {
        await revokeAllUserSessions(user._id);
    }

    await recordAuditLog({
        actor,
        action: "user.status_updated",
        category: "user",
        targetType: "User",
        targetId: user._id,
        organizationId: user.organizationId || null,
        requestId,
        severity: status === "suspended" ? "warning" : "info",
        summary: `Changed ${user.email} status from ${previousStatus} to ${status}`,
        metadata: { previousStatus, nextStatus: status, reason }
    });

    return user;
}

async function listOrganizations(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ name: re }, { companyEmail: re }, { industry: re }];
    }

    const [orgs, total] = await Promise.all([
        Organization.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Organization.countDocuments(filter)
    ]);

    const enriched = await Promise.all(
        orgs.map(async (org) => {
            const [memberCount, jobCount, appCount] = await Promise.all([
                User.countDocuments({ organizationId: org._id }),
                Job.countDocuments({ organizationId: org._id }),
                Application.countDocuments({ organizationId: org._id })
            ]);
            return {
                ...org,
                verificationStatus: org.verificationStatus || "unverified",
                memberCount,
                jobCount,
                applicationCount: appCount
            };
        })
    );

    return { items: enriched, page, limit, total };
}

async function updateOrganizationVerification(
    actor,
    orgId,
    { verificationStatus, notes = "" },
    requestId = ""
) {
    const org = await Organization.findById(orgId);
    if (!org) {
        throw AppError.notFound("Organization not found");
    }

    const previous = org.verificationStatus || "unverified";
    org.verificationStatus = verificationStatus;
    org.verifiedAt = verificationStatus === "verified" ? new Date() : null;
    org.verifiedBy = verificationStatus === "verified" ? actor._id : null;
    await org.save();

    await recordAuditLog({
        actor,
        action: "organization.verification_updated",
        category: "organization",
        targetType: "Organization",
        targetId: org._id,
        organizationId: org._id,
        requestId,
        severity: "info",
        summary: `Updated verification for ${org.name} from ${previous} to ${verificationStatus}`,
        metadata: { previous, verificationStatus, notes }
    });

    return org;
}

async function updateOrganizationStatus(actor, orgId, { status, reason = "" }, requestId = "") {
    const org = await Organization.findById(orgId);
    if (!org) {
        throw AppError.notFound("Organization not found");
    }

    const previous = org.status;
    org.status = status;
    await org.save();

    await recordAuditLog({
        actor,
        action: "organization.status_updated",
        category: "organization",
        targetType: "Organization",
        targetId: org._id,
        organizationId: org._id,
        requestId,
        severity: status === "suspended" ? "warning" : "info",
        summary: `Changed organization ${org.name} status from ${previous} to ${status}`,
        metadata: { previous, status, reason }
    });

    return org;
}

async function listExpenses(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.periodMonth) filter.periodMonth = query.periodMonth;

    const [items, total] = await Promise.all([
        Expense.find(filter)
            .sort({ periodMonth: -1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("recordedBy", "fullName email"),
        Expense.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function createExpense(actor, data, requestId = "") {
    const expense = await Expense.create({
        title: data.title,
        category: data.category,
        amountPaise: Math.round(data.amountInr * 100),
        currency: "INR",
        periodMonth: data.periodMonth,
        isEstimated: data.isEstimated !== false,
        notes: data.notes || "",
        recordedBy: actor._id
    });

    await recordAuditLog({
        actor,
        action: "expense.created",
        category: "expense",
        targetType: "Expense",
        targetId: expense._id,
        requestId,
        severity: "info",
        summary: `Recorded ${expense.isEstimated ? "estimated " : ""}expense "${expense.title}" (₹${data.amountInr.toFixed(2)}) for ${expense.periodMonth}`,
        metadata: { category: expense.category, periodMonth: expense.periodMonth, amountPaise: expense.amountPaise }
    });

    return expense;
}

async function deleteExpense(actor, expenseId, requestId = "") {
    const expense = await Expense.findByIdAndDelete(expenseId);
    if (!expense) {
        throw AppError.notFound("Expense record not found");
    }

    await recordAuditLog({
        actor,
        action: "expense.deleted",
        category: "expense",
        targetType: "Expense",
        targetId: expense._id,
        requestId,
        severity: "warning",
        summary: `Deleted expense "${expense.title}" (${expense.periodMonth})`,
        metadata: { category: expense.category, amountPaise: expense.amountPaise }
    });

    return { deleted: true, id: expense._id };
}

async function getUsageAnalytics() {
    const events = await UsageEvent.find({}).sort({ createdAt: -1 }).limit(500).lean();
    const byService = {};
    for (const ev of events) {
        if (!byService[ev.service]) {
            byService[ev.service] = { service: ev.service, requests: 0, errors: 0, fallbacks: 0, estimatedCostInr: 0 };
        }
        byService[ev.service].requests += ev.units || 0;
        if (ev.status === "error") byService[ev.service].errors += 1;
        if (ev.status === "fallback") byService[ev.service].fallbacks += 1;
        if (typeof ev.estimatedCostPaise === "number") {
            byService[ev.service].estimatedCostInr += ev.estimatedCostPaise / 100;
        }
    }

    return {
        services: Object.values(byService).map((s) => ({
            ...s,
            estimatedCostInr: Number(s.estimatedCostInr.toFixed(2))
        })),
        recentEventsCount: events.length,
        note: "Usage counts reflect logged UsageEvent records only. No provider billing data is fabricated."
    };
}

async function listAuditLogs(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 30, maxLimit: 100 });
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.severity) filter.severity = query.severity;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ action: re }, { summary: re }];
    }

    const [items, total] = await Promise.all([
        AuditLog.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("actorId", "fullName email role"),
        AuditLog.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getAssessmentsOverview() {
    // Phase 2 will populate live Assessment / AssessmentAttempt aggregations.
    // Until then return honest zero/empty metrics with zero fabricated numbers.
    return {
        available: false,
        totalAssessments: 0,
        totalAttempts: 0,
        completionRate: 0,
        averageScore: 0,
        discountEligibleAttempts: 0,
        scoreDistribution: [],
        note: "AI Assessment module is scheduled for Phase 2. No assessment attempts exist yet."
    };
}

module.exports = {
    isTestPayment,
    getOverview,
    listPayments,
    listRefunds,
    recordRefund,
    listInvoices,
    getSubscriptionsOverview,
    listUsers,
    updateUserStatus,
    listOrganizations,
    updateOrganizationVerification,
    updateOrganizationStatus,
    listExpenses,
    createExpense,
    deleteExpense,
    getUsageAnalytics,
    listAuditLogs,
    getAssessmentsOverview
};
