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
const { Resume } = require("../models/Resume");
const { PlatformSetting } = require("../models/PlatformSetting");
const { listPublicPlans, getPlanById } = require("../config/plans");
const { revokeAllUserSessions } = require("./auth.service");
const { recordAuditLog } = require("./auditLog.service");
const { trackDatabaseQuery } = require("./usageTracking.service");
const { parsePagination } = require("../utils/pagination");
const { toCsv } = require("../utils/csv");
const AppError = require("../utils/AppError");

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function buildDateRangeFilter(startDate, endDate, fieldName = "createdAt") {
    if (!startDate && !endDate) return null;
    const cond = {};
    if (startDate) cond.$gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) cond.$lte = new Date(`${endDate}T23:59:59.999Z`);
    return { [fieldName]: cond };
}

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
    const startedAt = Date.now();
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
        User.find({}).select("role status createdAt lastLoginAt").lean(),
        Organization.find({}).select("status verificationStatus createdAt").lean(),
        Job.countDocuments({}),
        Job.countDocuments({ status: "published" }),
        Application.countDocuments({}),
        Payment.find({}).select("userId organizationId billingScope amount refundedAmount gatewayFeePaise status isTestMode environment subscriptionExpiresAt planId createdAt").lean(),
        Refund.find({}).select("amountPaise isTestMode status createdAt").lean(),
        Expense.find({}).select("amountPaise category periodMonth isEstimated entrySource").lean(),
        UsageEvent.find({}).select("service units totalTokens estimatedCostPaise status periodMonth").lean()
    ]);

    const [jobsForTrend, appsForTrend] = await Promise.all([
        Job.find({}).select("createdAt").lean(),
        Application.find({}).select("createdAt").lean()
    ]);

    void trackDatabaseQuery({
        operation: "super_admin_overview",
        feature: "admin_analytics",
        durationMs: Math.max(0, Date.now() - startedAt),
        units: 11,
        metadata: { scope: "overview" }
    });

    const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const roleCounts = { super_admin: 0, admin: 0, recruiter: 0, candidate: 0 };
    let activeCandidates = 0;
    let activeRecruiters = 0;
    let monthlyActiveUsers = 0;
    let newRegistrations30d = 0;
    const growthMap = new Map();

    const touchGrowthMonth = (mk) => {
        if (!mk) return null;
        if (!growthMap.has(mk)) {
            growthMap.set(mk, { month: mk, users: 0, candidates: 0, recruiters: 0, jobs: 0, applications: 0 });
        }
        return growthMap.get(mk);
    };

    for (const u of users) {
        if (roleCounts[u.role] !== undefined) roleCounts[u.role] += 1;
        if (u.role === "candidate" && u.status === "active") activeCandidates += 1;
        if ((u.role === "recruiter" || u.role === "admin") && u.status === "active") activeRecruiters += 1;
        if (u.lastLoginAt && new Date(u.lastLoginAt).getTime() >= thirtyDaysAgoMs) {
            monthlyActiveUsers += 1;
        }
        if (u.createdAt && new Date(u.createdAt).getTime() >= thirtyDaysAgoMs) {
            newRegistrations30d += 1;
        }
        const gb = touchGrowthMonth(monthKeyFromDate(u.createdAt));
        if (gb) {
            gb.users += 1;
            if (u.role === "candidate") gb.candidates += 1;
            if (u.role === "recruiter" || u.role === "admin") gb.recruiters += 1;
        }
    }

    for (const j of jobsForTrend || []) {
        const gb = touchGrowthMonth(monthKeyFromDate(j.createdAt));
        if (gb) gb.jobs += 1;
    }
    for (const a of appsForTrend || []) {
        const gb = touchGrowthMonth(monthKeyFromDate(a.createdAt));
        if (gb) gb.applications += 1;
    }

    const orgVerificationCounts = { verified: 0, pending: 0, unverified: 0, rejected: 0 };
    for (const o of organizations) {
        const vs = o.verificationStatus || "unverified";
        if (orgVerificationCounts[vs] !== undefined) orgVerificationCounts[vs] += 1;
        else orgVerificationCounts.unverified += 1;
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
    let actualExpensesPaise = 0;
    let estimatedOnlyExpensesPaise = 0;
    let importedExpensesPaise = 0;
    const expenseByCategory = {};
    for (const e of expenses) {
        const amt = Number(e.amountPaise) || 0;
        totalExpensesPaise += amt;
        if (e.entrySource === "imported") {
            importedExpensesPaise += amt;
        } else if (e.isEstimated === false) {
            actualExpensesPaise += amt;
        } else {
            estimatedOnlyExpensesPaise += amt;
        }
        expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + amt;
        const bucket = touchMonth(e.periodMonth);
        if (bucket) bucket.expensesInr = Number((bucket.expensesInr + amt / 100).toFixed(2));
    }

    const usageSummary = {
        geminiCalls: 0,
        geminiTokens: 0,
        mlCalls: 0,
        storageOps: 0,
        youtubeCalls: 0,
        databaseCalls: 0
    };
    for (const ev of usageEvents) {
        const units = Number(ev.units) || 0;
        if (ev.service === "gemini_api") {
            usageSummary.geminiCalls += units;
            if (typeof ev.totalTokens === "number") usageSummary.geminiTokens += ev.totalTokens;
        } else if (ev.service === "ml_service") usageSummary.mlCalls += units;
        else if (ev.service === "storage") usageSummary.storageOps += units;
        else if (ev.service === "youtube_api") usageSummary.youtubeCalls += units;
        else if (ev.service === "database") usageSummary.databaseCalls += units;
    }

    const paymentAttempts = successCount + failedCount;
    const monthlyTrend = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

    const activeCandSubs = activeCandidateSubUsers.size;
    const activeOrgSubs = activeOrgSubIds.size;
    const eligibleCandidates = activeCandidates;
    const candidatePaidPaymentCounts = new Map();
    let subscriptionCancellations = 0;
    for (const p of payments) {
        if (p.status === "refunded") subscriptionCancellations += 1;
        if (ACTIVE_PREMIUM_STATUSES.includes(p.status) && (p.billingScope || "candidate") === "candidate") {
            const uid = String(p.userId);
            candidatePaidPaymentCounts.set(uid, (candidatePaidPaymentCounts.get(uid) || 0) + 1);
        }
    }
    let candidateRenewals = 0;
    for (const count of candidatePaidPaymentCounts.values()) {
        if (count > 1) candidateRenewals += count - 1;
    }
    const freeCandidates = Math.max(0, eligibleCandidates - activeCandSubs);
    const candidateConversionRate =
        eligibleCandidates > 0 ? Number(((activeCandSubs / eligibleCandidates) * 100).toFixed(1)) : 0;
    const growthTrend = [...growthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

    return {
        environmentNotice: "Razorpay is strictly in TEST MODE. Test/simulated transactions are excluded from verified live revenue and profit calculations.",
        financial: {
            verifiedLiveRevenueInr: Number((liveRevenuePaise / 100).toFixed(2)),
            testModeTransactionValueInr: Number((testTransactionPaise / 100).toFixed(2)),
            verifiedLiveRefundsInr: Number((liveRefundsPaise / 100).toFixed(2)),
            testModeRefundsInr: Number((testRefundsPaise / 100).toFixed(2)),
            estimatedExpensesInr: Number((totalExpensesPaise / 100).toFixed(2)),
            actualExpensesInr: Number((actualExpensesPaise / 100).toFixed(2)),
            estimatedOnlyExpensesInr: Number((estimatedOnlyExpensesPaise / 100).toFixed(2)),
            importedExpensesInr: Number((importedExpensesPaise / 100).toFixed(2)),
            gatewayFeesInr: hasGatewayFeeData ? Number((gatewayFeesPaise / 100).toFixed(2)) : null,
            // Operating result uses ONLY real verified live revenue minus recorded expenses (never test money).
            estimatedOperatingResultInr: Number(((liveRevenuePaise - liveRefundsPaise - totalExpensesPaise) / 100).toFixed(2)),
            monthlyRecurringRevenueInr: 0, // No recurring live billing enabled yet (test mode one-time only)
            activeCandidateSubscriptions: activeCandSubs,
            activeOrganizationSubscriptions: activeOrgSubs,
            candidateRenewals,
            subscriptionCancellations,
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
            monthlyActiveUsers,
            newRegistrations30d,
            totalOrganizations: organizations.length,
            activeOrganizations,
            verifiedOrganizations,
            jobsTotal: jobsCount,
            jobsPublished: publishedJobsCount,
            applicationsTotal: applicationsCount,
            freeToPremiumConversion: candidateConversionRate,
            roleCounts
        },
        conversion: {
            eligibleCandidates,
            premiumCandidates: activeCandSubs,
            freeCandidates,
            candidateConversionRate,
            formula: "premiumCandidates / eligibleCandidates * 100",
            candidateRenewals,
            subscriptionCancellations,
            organizationBillingEnforced: false
        },
        orgVerificationStats: Object.entries(orgVerificationCounts).map(([status, count]) => ({ status, count })),
        usageSummary,
        expenseByCategory: Object.entries(expenseByCategory).map(([category, paise]) => ({
            category,
            amountInr: Number((paise / 100).toFixed(2))
        })),
        monthlyTrend,
        growthTrend
    };
}

function buildPaymentFilter(query = {}) {
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.billingScope) filter.billingScope = query.billingScope;
    if (query.environment === "live") {
        filter.environment = "live";
        filter.isTestMode = false;
    } else if (query.environment === "test") {
        filter.$or = [{ isTestMode: true }, { isTestMode: { $exists: false } }, { environment: "test" }];
    }
    const dateCond = buildDateRangeFilter(query.startDate, query.endDate, "createdAt");
    if (dateCond) Object.assign(filter, dateCond);
    return filter;
}

function normalizePaymentRow(doc) {
    const raw = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
    const test = isTestPayment(raw);
    return {
        ...raw,
        originalAmount: raw.originalAmount ?? raw.amount ?? 0,
        discountAmount: raw.discountAmount ?? 0,
        isTestMode: test,
        environment: test ? "test" : "live"
    };
}

async function listPayments(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const filter = buildPaymentFilter(query);

    let items;
    let total;
    if (query.search) {
        // Fetch bounded set and match payer name/email or order/payment ID safely
        const needle = query.search.trim().toLowerCase();
        const all = await Payment.find(filter)
            .sort({ createdAt: -1 })
            .limit(1000)
            .populate("userId", "fullName email role")
            .populate("organizationId", "name slug");
        const matched = all.map(normalizePaymentRow).filter((p) => {
            const fields = [
                p.razorpayOrderId,
                p.razorpayPaymentId,
                p.planId,
                p.userId?.fullName,
                p.userId?.email,
                p.organizationId?.name
            ];
            return fields.some((f) => String(f || "").toLowerCase().includes(needle));
        });
        total = matched.length;
        items = matched.slice(skip, skip + limit);
    } else {
        const [rows, count] = await Promise.all([
            Payment.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate("userId", "fullName email role")
                .populate("organizationId", "name slug"),
            Payment.countDocuments(filter)
        ]);
        items = rows.map(normalizePaymentRow);
        total = count;
    }

    return { items, page, limit, total };
}

async function getPaymentById(paymentId) {
    const payment = await Payment.findById(paymentId)
        .populate("userId", "fullName email role status")
        .populate("organizationId", "name slug companyEmail");
    if (!payment) {
        throw AppError.notFound("Payment record not found", "PAYMENT_NOT_FOUND");
    }
    const [refunds, invoice] = await Promise.all([
        Refund.find({ paymentId: payment._id }).sort({ createdAt: -1 }).populate("initiatedBy", "fullName email").lean(),
        Invoice.findOne({ paymentId: payment._id }).lean()
    ]);
    return {
        payment: normalizePaymentRow(payment),
        refunds,
        invoice: invoice || null
    };
}

async function exportPaymentsCsv(query = {}) {
    const { items } = await listPayments({ ...query, page: 1, limit: 100 });
    return toCsv(
        [
            { label: "Date (UTC)", value: (r) => (r.createdAt ? new Date(r.createdAt).toISOString() : "") },
            { label: "Payer Name", value: (r) => r.userId?.fullName || r.organizationId?.name || "" },
            { label: "Payer Email", value: (r) => r.userId?.email || "" },
            { label: "Scope", value: (r) => r.billingScope || "candidate" },
            { label: "Plan", key: "planId" },
            { label: "Original (INR)", value: (r) => ((r.originalAmount || 0) / 100).toFixed(2) },
            { label: "Discount (INR)", value: (r) => ((r.discountAmount || 0) / 100).toFixed(2) },
            { label: "Final (INR)", value: (r) => ((r.amount || 0) / 100).toFixed(2) },
            { label: "Refunded (INR)", value: (r) => ((r.refundedAmount || 0) / 100).toFixed(2) },
            { label: "Razorpay Order ID", key: "razorpayOrderId" },
            { label: "Razorpay Payment ID", value: (r) => r.razorpayPaymentId || "" },
            { label: "Environment", value: (r) => (r.isTestMode ? "TEST / SIMULATED" : "LIVE") },
            { label: "Status", key: "status" }
        ],
        items
    );
}

async function getFinancialReport() {
    const [payments, refunds, expenses] = await Promise.all([
        Payment.find({}).lean(),
        Refund.find({}).lean(),
        Expense.find({}).lean()
    ]);

    const monthlyMap = new Map();
    const byPlan = new Map();
    const ensureMonth = (mk) => {
        if (!mk) return null;
        if (!monthlyMap.has(mk)) {
            monthlyMap.set(mk, {
                month: mk,
                liveRevenueInr: 0,
                testValueInr: 0,
                liveRefundsInr: 0,
                testRefundsInr: 0,
                actualExpensesInr: 0,
                estimatedExpensesInr: 0,
                transactionCount: 0
            });
        }
        return monthlyMap.get(mk);
    };

    for (const p of payments) {
        const mk = monthKeyFromDate(p.createdAt);
        const bucket = ensureMonth(mk);
        if (bucket) bucket.transactionCount += 1;

        if (!ACTIVE_PREMIUM_STATUSES.includes(p.status) && p.status !== "refunded") continue;
        const test = isTestPayment(p);
        const amtInr = (Number(p.amount) || 0) / 100;
        if (bucket) {
            if (test) bucket.testValueInr += amtInr;
            else bucket.liveRevenueInr += amtInr;
        }
        const planKey = `${p.billingScope || "candidate"}:${p.planId || "unknown"}:${test ? "test" : "live"}`;
        if (!byPlan.has(planKey)) {
            byPlan.set(planKey, {
                scope: p.billingScope || "candidate",
                planId: p.planId || "unknown",
                environment: test ? "test" : "live",
                count: 0,
                totalInr: 0
            });
        }
        const pb = byPlan.get(planKey);
        pb.count += 1;
        pb.totalInr += amtInr;
    }

    for (const r of refunds) {
        const bucket = ensureMonth(monthKeyFromDate(r.createdAt));
        if (!bucket) continue;
        const amtInr = (Number(r.amountPaise) || 0) / 100;
        if (r.isTestMode !== false) bucket.testRefundsInr += amtInr;
        else bucket.liveRefundsInr += amtInr;
    }

    for (const e of expenses) {
        const bucket = ensureMonth(e.periodMonth);
        if (!bucket) continue;
        const amtInr = (Number(e.amountPaise) || 0) / 100;
        if (e.isEstimated === false) bucket.actualExpensesInr += amtInr;
        else bucket.estimatedExpensesInr += amtInr;
    }

    const round2 = (n) => Number((n || 0).toFixed(2));
    return {
        notice: "Razorpay TEST MODE transactions are strictly excluded from verified live revenue.",
        monthlySummary: [...monthlyMap.values()]
            .sort((a, b) => b.month.localeCompare(a.month))
            .map((m) => ({
                ...m,
                liveRevenueInr: round2(m.liveRevenueInr),
                testValueInr: round2(m.testValueInr),
                liveRefundsInr: round2(m.liveRefundsInr),
                testRefundsInr: round2(m.testRefundsInr),
                actualExpensesInr: round2(m.actualExpensesInr),
                estimatedExpensesInr: round2(m.estimatedExpensesInr)
            })),
        bySubscriptionType: [...byPlan.values()].map((b) => ({ ...b, totalInr: round2(b.totalInr) }))
    };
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

async function generateInvoice(actor, { paymentId }, requestId = "") {
    const existing = await Invoice.findOne({ paymentId });
    if (existing) {
        return { invoice: existing, created: false };
    }

    const payment = await Payment.findById(paymentId)
        .populate("userId", "fullName email")
        .populate("organizationId", "name companyEmail");
    if (!payment) {
        throw AppError.notFound("Payment record not found", "PAYMENT_NOT_FOUND");
    }
    if (!ACTIVE_PREMIUM_STATUSES.includes(payment.status) && payment.status !== "refunded") {
        throw AppError.badRequest("Payment receipts can only be generated for verified or captured payments.");
    }

    const customerName =
        payment.billingScope === "organization"
            ? (payment.organizationId?.name || "")
            : (payment.userId?.fullName || "");
    const customerEmail =
        payment.billingScope === "organization"
            ? (payment.organizationId?.companyEmail || payment.userId?.email || "")
            : (payment.userId?.email || "");
    if (!customerName && !customerEmail) {
        throw AppError.badRequest("Customer details are missing for this payment; cannot generate receipt.");
    }

    const testMode = isTestPayment(payment);
    const plan = getPlanById(payment.planId);
    const now = new Date();
    const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const suffix = String(payment._id).slice(-6).toUpperCase();
    const invoiceNumber = `TIQ-${testMode ? "TEST-" : ""}${ym}-${suffix}`;

    const invoice = await Invoice.create({
        invoiceNumber,
        paymentId: payment._id,
        userId: payment.userId?._id || payment.userId,
        organizationId: payment.organizationId?._id || payment.organizationId || null,
        billingScope: payment.billingScope || "candidate",
        documentType: "payment_receipt",
        customerName,
        customerEmail,
        planId: payment.planId,
        planName: plan ? plan.name : payment.planId,
        originalAmountPaise: payment.originalAmount ?? payment.amount,
        discountAmountPaise: payment.discountAmount ?? 0,
        totalAmountPaise: payment.amount,
        currency: payment.currency || "INR",
        isTestMode: testMode,
        paymentOrderId: payment.razorpayOrderId || "",
        paymentReference: payment.razorpayPaymentId || "",
        issuedAt: now,
        notes: testMode
            ? "Simulated TEST MODE payment receipt. Not a GST/tax invoice and no real funds collected."
            : "Payment receipt (not a GST tax invoice)."
    });

    await recordAuditLog({
        actor,
        action: "invoice.generated",
        category: "payment",
        targetType: "Invoice",
        targetId: invoice._id,
        organizationId: invoice.organizationId || null,
        requestId,
        severity: "info",
        summary: `Generated ${testMode ? "TEST " : ""}payment receipt ${invoice.invoiceNumber} for order ${payment.razorpayOrderId}`,
        metadata: { documentType: "payment_receipt", isTestMode: testMode, totalAmountPaise: invoice.totalAmountPaise }
    });

    return { invoice, created: true };
}

async function getInvoiceDownloadHtml(invoiceId) {
    const inv = await Invoice.findById(invoiceId)
        .populate("userId", "fullName email")
        .populate("organizationId", "name companyEmail")
        .lean();
    if (!inv) {
        throw AppError.notFound("Receipt/invoice not found", "INVOICE_NOT_FOUND");
    }

    const fmtInr = (paise) => `₹${(Number(paise || 0) / 100).toFixed(2)}`;
    const customerName = inv.customerName || inv.organizationId?.name || inv.userId?.fullName || "Customer";
    const customerEmail = inv.customerEmail || inv.organizationId?.companyEmail || inv.userId?.email || "—";
    const label = inv.documentType === "tax_invoice" ? "Tax Invoice" : "Payment Receipt";
    const envBadge = inv.isTestMode
        ? `<div style="display:inline-block;padding:4px 10px;border:1px solid #f59e0b;background:#fef3c7;color:#92400e;border-radius:6px;font-size:12px;font-weight:700;">TEST / SIMULATED — NO REAL PAYMENT</div>`
        : "";

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(inv.invoiceNumber)} — TalentIQ ${escapeHtml(label)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0B1020; max-width: 720px; margin: 40px auto; padding: 0 24px; }
  .card { border: 1px solid #E2E8F0; border-radius: 12px; padding: 32px; }
  .row { display: flex; justify-content: space-between; margin: 10px 0; font-size: 14px; }
  .muted { color: #64748B; font-size: 12px; }
  hr { border: 0; border-top: 1px solid #E2E8F0; margin: 20px 0; }
  .total { font-size: 18px; font-weight: 700; }
</style>
</head>
<body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
      <div>
        <h1 style="margin:0;font-size:22px;">TalentIQ ${escapeHtml(label)}</h1>
        <p class="muted" style="margin:4px 0 0;">Document #: ${escapeHtml(inv.invoiceNumber)}</p>
      </div>
      ${envBadge}
    </div>
    <hr />
    <div class="row"><span class="muted">Issued Date</span><strong>${escapeHtml(new Date(inv.issuedAt).toISOString().slice(0, 10))}</strong></div>
    <div class="row"><span class="muted">Customer</span><strong>${escapeHtml(customerName)} (${escapeHtml(customerEmail)})</strong></div>
    <div class="row"><span class="muted">Account Type</span><span style="text-transform:capitalize;">${escapeHtml(inv.billingScope || "candidate")}</span></div>
    <div class="row"><span class="muted">Plan Description</span><strong>${escapeHtml(inv.planName || inv.planId)}</strong></div>
    <div class="row"><span class="muted">Order Reference</span><span style="font-family:monospace;">${escapeHtml(inv.paymentOrderId || "—")}</span></div>
    <div class="row"><span class="muted">Payment Reference</span><span style="font-family:monospace;">${escapeHtml(inv.paymentReference || "—")}</span></div>
    <hr />
    <div class="row"><span>Original Amount</span><span>${escapeHtml(fmtInr(inv.originalAmountPaise))}</span></div>
    <div class="row"><span>Discount</span><span>-${escapeHtml(fmtInr(inv.discountAmountPaise))}</span></div>
    <div class="row total"><span>Final Amount</span><span>${escapeHtml(fmtInr(inv.totalAmountPaise))}</span></div>
    <hr />
    <p class="muted">${escapeHtml(inv.notes || "This is a payment receipt and not a GST tax invoice.")}</p>
  </div>
</body>
</html>`;

    return { filename: `${inv.invoiceNumber}.html`, html };
}

async function getSubscriptionsOverview(query = {}) {
    const now = new Date();
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const payments = await Payment.find({})
        .sort({ createdAt: -1 })
        .limit(500)
        .populate("userId", "fullName email role")
        .populate("organizationId", "name slug")
        .lean();

    const renewalsByOwner = new Map();
    for (const p of payments) {
        if (ACTIVE_PREMIUM_STATUSES.includes(p.status)) {
            const ownerKey = p.billingScope === "organization" ? String(p.organizationId?._id || p.organizationId) : String(p.userId?._id || p.userId);
            renewalsByOwner.set(ownerKey, (renewalsByOwner.get(ownerKey) || 0) + 1);
        }
    }

    let subscriptions = payments.map((p) => {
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
        const ownerKey = p.billingScope === "organization" ? String(p.organizationId?._id || p.organizationId) : String(p.userId?._id || p.userId);
        const ownerObj = p.billingScope === "organization" ? p.organizationId : p.userId;
        const plan = getPlanById(p.planId);
        return {
            _id: p._id,
            planId: p.planId,
            planName: plan ? plan.name : p.planId,
            billingScope: p.billingScope || "candidate",
            owner: ownerObj,
            status: derivedStatus,
            paymentStatus: p.status,
            paymentReference: p.razorpayPaymentId || p.razorpayOrderId || "",
            amountInr: Number(((p.amount || 0) / 100).toFixed(2)),
            isTestMode: isTestPayment(p),
            renewalCount: Math.max(0, (renewalsByOwner.get(ownerKey) || 0) - 1),
            startedAt: p.createdAt,
            expiresAt: p.subscriptionExpiresAt,
            createdAt: p.createdAt
        };
    });

    if (query.status) {
        subscriptions = subscriptions.filter((s) => s.status === query.status);
    }
    if (query.billingScope) {
        subscriptions = subscriptions.filter((s) => s.billingScope === query.billingScope);
    }
    if (query.search) {
        const needle = query.search.trim().toLowerCase();
        subscriptions = subscriptions.filter((s) =>
            [s.owner?.fullName, s.owner?.email, s.owner?.name, s.planName, s.paymentReference]
                .some((v) => String(v || "").toLowerCase().includes(needle))
        );
    }

    const total = subscriptions.length;
    const paged = subscriptions.slice(skip, skip + limit);

    return {
        candidatePlans: listPublicPlans(),
        organizationPlans: getOrgFuturePlans(),
        subscriptions: paged,
        meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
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

    const [items, total, activePayments] = await Promise.all([
        User.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("organizationId", "name slug status"),
        User.countDocuments(filter),
        Payment.find({ status: { $in: ACTIVE_PREMIUM_STATUSES } })
            .select("userId subscriptionExpiresAt")
            .lean()
    ]);

    const nowMs = Date.now();
    const premiumUserIds = new Set();
    for (const p of activePayments || []) {
        if (p.subscriptionExpiresAt && new Date(p.subscriptionExpiresAt).getTime() > nowMs) {
            premiumUserIds.add(String(p.userId));
        }
    }

    const enriched = items.map((doc) => {
        const raw = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
        return {
            ...raw,
            subscriptionStatus: raw.role === "candidate"
                ? (premiumUserIds.has(String(raw._id)) ? "premium" : "free")
                : "n/a"
        };
    });

    return { items: enriched, page, limit, total };
}

async function getUserDetail(userId) {
    const user = await User.findById(userId).populate("organizationId", "name slug status verificationStatus");
    if (!user) {
        throw AppError.notFound("User not found");
    }
    const [payments, activityLogs] = await Promise.all([
        Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
        AuditLog.find({ targetId: String(user._id) }).sort({ createdAt: -1 }).limit(15).populate("actorId", "fullName email role").lean()
    ]);
    const nowMs = Date.now();
    const activePayment = payments.find(
        (p) =>
            ACTIVE_PREMIUM_STATUSES.includes(p.status) &&
            p.subscriptionExpiresAt &&
            new Date(p.subscriptionExpiresAt).getTime() > nowMs
    );
    return {
        user: typeof user.toJSON === "function" ? user.toJSON() : user,
        subscription: activePayment
            ? { status: "premium", planId: activePayment.planId, expiresAt: activePayment.subscriptionExpiresAt, isTestMode: isTestPayment(activePayment) }
            : { status: user.role === "candidate" ? "free" : "n/a", planId: user.role === "candidate" ? "free" : null, expiresAt: null },
        activityLogs
    };
}

async function updateUserStatus(actor, userId, { status, reason = "" }, requestId = "") {
    if (String(actor._id) === String(userId) && status !== "active") {
        throw AppError.badRequest("You cannot suspend or deactivate your own Super Admin account.");
    }
    if (status === "suspended" && (!reason || reason.trim().length < 3)) {
        throw AppError.badRequest("A suspension reason (minimum 3 characters) is required.");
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
        action: status === "suspended" ? "user.suspended" : status === "active" && previousStatus === "suspended" ? "user.reactivated" : "user.status_updated",
        category: "user",
        targetType: "User",
        targetId: user._id,
        organizationId: user.organizationId || null,
        requestId,
        severity: status === "suspended" ? "warning" : "info",
        result: "success",
        reason: reason.trim(),
        summary: `Changed ${user.email} status from ${previousStatus} to ${status}`,
        metadata: { previousStatus, nextStatus: status }
    });

    return user;
}

async function getOrganizationDetail(orgId) {
    const org = await Organization.findById(orgId).lean();
    if (!org) {
        throw AppError.notFound("Organization not found");
    }
    const [memberCount, jobCount, appCount, activityLogs] = await Promise.all([
        User.countDocuments({ organizationId: org._id }),
        Job.countDocuments({ organizationId: org._id }),
        Application.countDocuments({ organizationId: org._id }),
        AuditLog.find({ organizationId: org._id }).sort({ createdAt: -1 }).limit(20).populate("actorId", "fullName email role").lean()
    ]);
    return {
        organization: {
            ...org,
            verificationStatus: org.verificationStatus || "unverified",
            memberCount,
            jobCount,
            applicationCount: appCount,
            subscriptionStatus: "not_enforced"
        },
        activityLogs
    };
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
        entrySource: data.entrySource || "manual",
        pricingSource: data.pricingSource || "",
        pricingEffectiveDate: data.pricingEffectiveDate || "",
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
        summary: `Recorded ${expense.entrySource} ${expense.isEstimated ? "estimated " : "actual "}expense "${expense.title}" (₹${data.amountInr.toFixed(2)}) for ${expense.periodMonth}`,
        metadata: {
            category: expense.category,
            periodMonth: expense.periodMonth,
            amountPaise: expense.amountPaise,
            entrySource: expense.entrySource
        }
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

function buildUsageFilter(query = {}) {
    const filter = {};
    if (query.service) filter.service = query.service;
    if (query.feature) filter.feature = query.feature;
    if (query.status) filter.status = query.status;

    if (query.startDate || query.endDate) {
        filter.eventDate = {};
        if (query.startDate) filter.eventDate.$gte = query.startDate;
        if (query.endDate) filter.eventDate.$lte = query.endDate;
    }
    return filter;
}

function getBillingIntegrationStatus() {
    return [
        {
            provider: "Vercel",
            category: "hosting",
            status: "not_connected",
            mode: "manual_entry",
            detail: "Requires authorized Vercel Billing/Team API token; automatic import is disabled."
        },
        {
            provider: "MongoDB Atlas",
            category: "database",
            status: "not_connected",
            mode: "manual_entry",
            detail: "Requires Atlas Admin API credentials with billing scope; only app-level query counts are tracked."
        },
        {
            provider: "Google Gemini API",
            category: "ai_api",
            status: "usage_only",
            mode: "manual_entry",
            detail: "Token counts and request metrics are captured from API responses; no assumed pricing is applied."
        },
        {
            provider: "Razorpay",
            category: "payment_fees",
            status: "test_mode",
            mode: "test_only",
            detail: "Strictly in TEST MODE; test transactions are excluded from verified live revenue and fees."
        }
    ];
}

async function getUsageAnalytics(query = {}) {
    const startedAt = Date.now();
    const filter = buildUsageFilter(query);
    const granularity = query.granularity === "month" ? "month" : "day";

    const [
        events,
        totalMatchingCount,
        resumes,
        usersCount,
        orgsCount,
        jobsCount,
        appsCount,
        usageTotalCount
    ] = await Promise.all([
        UsageEvent.find(filter)
            .sort({ createdAt: -1 })
            .limit(2000)
            .select("service provider model feature operation units inputTokens outputTokens totalTokens durationMs bytes estimatedCostPaise status eventDate periodMonth createdAt")
            .lean(),
        UsageEvent.countDocuments(filter),
        Resume.find({}).select("fileSize storageProvider").lean(),
        User.countDocuments({}),
        Organization.countDocuments({}),
        Job.countDocuments({}),
        Application.countDocuments({}),
        UsageEvent.countDocuments({})
    ]);

    const summary = {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        fallbackRequests: 0,
        geminiRequests: 0,
        geminiInputTokens: 0,
        geminiOutputTokens: 0,
        geminiTotalTokens: 0,
        hasTokenMetadata: false,
        mlRequests: 0,
        resumeParseRequests: 0,
        mlMatchRequests: 0,
        storageOperations: 0,
        storageUploads: 0,
        storageDownloads: 0,
        storageDeletes: 0,
        storageEventBytes: 0,
        databaseOperations: 0,
        youtubeRequests: 0
    };

    const byService = new Map();
    const byFeature = new Map();
    const trendMap = new Map();
    const featureSet = new Set();

    for (const ev of events) {
        const units = Number(ev.units) || 0;
        const duration = typeof ev.durationMs === "number" && Number.isFinite(ev.durationMs) ? ev.durationMs : null;
        const inTok = typeof ev.inputTokens === "number" ? ev.inputTokens : 0;
        const outTok = typeof ev.outputTokens === "number" ? ev.outputTokens : 0;
        const totTok = typeof ev.totalTokens === "number" ? ev.totalTokens : 0;
        const bytes = typeof ev.bytes === "number" ? ev.bytes : 0;
        const featureName = ev.feature || "general";
        featureSet.add(featureName);

        summary.totalRequests += units;
        if (ev.status === "error") summary.failedRequests += 1;
        else if (ev.status === "fallback") summary.fallbackRequests += 1;
        else summary.successfulRequests += 1;

        if (ev.service === "gemini_api") {
            summary.geminiRequests += units;
            summary.geminiInputTokens += inTok;
            summary.geminiOutputTokens += outTok;
            summary.geminiTotalTokens += totTok;
            if (ev.totalTokens != null || ev.inputTokens != null || ev.outputTokens != null) {
                summary.hasTokenMetadata = true;
            }
        } else if (ev.service === "ml_service") {
            summary.mlRequests += units;
            if (ev.operation === "resume_parse") summary.resumeParseRequests += units;
            else if (ev.operation === "job_match") summary.mlMatchRequests += units;
        } else if (ev.service === "storage") {
            summary.storageOperations += units;
            summary.storageEventBytes += bytes;
            if (ev.operation === "file_upload") summary.storageUploads += units;
            else if (ev.operation === "file_download") summary.storageDownloads += units;
            else if (ev.operation === "file_delete") summary.storageDeletes += units;
        } else if (ev.service === "database") {
            summary.databaseOperations += units;
        } else if (ev.service === "youtube_api") {
            summary.youtubeRequests += units;
        }

        if (!byService.has(ev.service)) {
            byService.set(ev.service, {
                service: ev.service,
                requests: 0,
                successes: 0,
                errors: 0,
                fallbacks: 0,
                inputTokens: 0,
                outputTokens: 0,
                totalTokens: 0,
                bytes: 0,
                durationSum: 0,
                durationCount: 0,
                estimatedCostPaise: 0,
                hasCost: false
            });
        }
        const sBucket = byService.get(ev.service);
        sBucket.requests += units;
        if (ev.status === "error") sBucket.errors += 1;
        else if (ev.status === "fallback") sBucket.fallbacks += 1;
        else sBucket.successes += 1;
        sBucket.inputTokens += inTok;
        sBucket.outputTokens += outTok;
        sBucket.totalTokens += totTok;
        sBucket.bytes += bytes;
        if (duration != null) {
            sBucket.durationSum += duration;
            sBucket.durationCount += 1;
        }
        if (typeof ev.estimatedCostPaise === "number") {
            sBucket.estimatedCostPaise += ev.estimatedCostPaise;
            sBucket.hasCost = true;
        }

        if (!byFeature.has(featureName)) {
            byFeature.set(featureName, {
                feature: featureName,
                requests: 0,
                errors: 0,
                fallbacks: 0,
                totalTokens: 0
            });
        }
        const fBucket = byFeature.get(featureName);
        fBucket.requests += units;
        if (ev.status === "error") fBucket.errors += 1;
        else if (ev.status === "fallback") fBucket.fallbacks += 1;
        fBucket.totalTokens += totTok;

        const fallbackDate = ev.createdAt ? new Date(ev.createdAt).toISOString() : new Date().toISOString();
        const periodKey = granularity === "month"
            ? (ev.periodMonth || fallbackDate.slice(0, 7))
            : (ev.eventDate || fallbackDate.slice(0, 10));

        if (!trendMap.has(periodKey)) {
            trendMap.set(periodKey, {
                period: periodKey,
                totalRequests: 0,
                geminiRequests: 0,
                geminiTokens: 0,
                mlRequests: 0,
                storageOps: 0,
                databaseOps: 0,
                youtubeRequests: 0,
                failedRequests: 0
            });
        }
        const tBucket = trendMap.get(periodKey);
        tBucket.totalRequests += units;
        if (ev.status === "error") tBucket.failedRequests += 1;
        if (ev.service === "gemini_api") {
            tBucket.geminiRequests += units;
            tBucket.geminiTokens += totTok;
        } else if (ev.service === "ml_service") {
            tBucket.mlRequests += units;
        } else if (ev.service === "storage") {
            tBucket.storageOps += units;
        } else if (ev.service === "database") {
            tBucket.databaseOps += units;
        } else if (ev.service === "youtube_api") {
            tBucket.youtubeRequests += units;
        }
    }

    const storageByProvider = {};
    let totalStoredBytes = 0;
    for (const r of resumes) {
        const size = typeof r.fileSize === "number" ? r.fileSize : 0;
        totalStoredBytes += size;
        const prov = r.storageProvider || "unknown";
        if (!storageByProvider[prov]) {
            storageByProvider[prov] = { provider: prov, files: 0, bytes: 0 };
        }
        storageByProvider[prov].files += 1;
        storageByProvider[prov].bytes += size;
    }

    const parsedRetention = Number(process.env.USAGE_RETENTION_DAYS);
    const retentionPolicy = {
        configuredDays: Number.isFinite(parsedRetention) && parsedRetention > 0 ? Math.floor(parsedRetention) : null,
        mode: "manual_retention"
    };

    void trackDatabaseQuery({
        operation: "super_admin_usage_analytics",
        feature: "admin_analytics",
        durationMs: Math.max(0, Date.now() - startedAt),
        units: 8,
        metadata: { granularity, sampledEvents: events.length }
    });

    return {
        summary,
        services: [...byService.values()].map((s) => ({
            service: s.service,
            requests: s.requests,
            successes: s.successes,
            errors: s.errors,
            fallbacks: s.fallbacks,
            inputTokens: s.inputTokens,
            outputTokens: s.outputTokens,
            totalTokens: s.totalTokens,
            bytes: s.bytes,
            avgDurationMs: s.durationCount > 0 ? Math.round(s.durationSum / s.durationCount) : null,
            estimatedCostInr: s.hasCost ? Number((s.estimatedCostPaise / 100).toFixed(2)) : null
        })),
        features: [...byFeature.values()].sort((a, b) => b.requests - a.requests),
        availableFeatures: [...featureSet].sort(),
        trends: [...trendMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
        granularity,
        storageSnapshot: {
            activeFiles: resumes.length,
            totalBytes: totalStoredBytes,
            byProvider: Object.values(storageByProvider),
            note: "Computed from stored Resume metadata. Operation counts do not represent actual Vercel Blob billing."
        },
        databaseSnapshot: {
            trackedCollections: {
                users: usersCount,
                organizations: orgsCount,
                jobs: jobsCount,
                applications: appsCount,
                resumes: resumes.length,
                usageEvents: usageTotalCount
            },
            note: "Application-level counts only; not actual MongoDB Atlas billing metrics."
        },
        billingIntegrationStatus: getBillingIntegrationStatus(),
        retentionPolicy,
        recentEventsCount: events.length,
        totalMatchingCount,
        sampledCap: 2000,
        note: "Metrics reflect actual logged UsageEvent records (up to the latest 2,000 matching events). No token counts or API costs are fabricated."
    };
}

async function listUsageEvents(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const filter = buildUsageFilter(query);

    const [items, total] = await Promise.all([
        UsageEvent.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("service provider model feature operation units unitType inputTokens outputTokens totalTokens durationMs bytes errorCode status eventDate periodMonth metadata createdAt")
            .lean(),
        UsageEvent.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

function buildAuditFilter(query = {}) {
    const filter = {};
    if (query.category) filter.category = query.category;
    if (query.severity) filter.severity = query.severity;
    if (query.result) filter.result = query.result;
    if (query.actorId) filter.actorId = query.actorId;
    if (query.search) {
        const re = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ action: re }, { summary: re }, { reason: re }];
    }
    const dateCond = buildDateRangeFilter(query.startDate, query.endDate, "createdAt");
    if (dateCond) Object.assign(filter, dateCond);
    return filter;
}

async function listAuditLogs(query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 30, maxLimit: 100 });
    const filter = buildAuditFilter(query);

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

async function exportAuditLogsCsv(query = {}) {
    const { items } = await listAuditLogs({ ...query, page: 1, limit: 100 });
    return toCsv(
        [
            { label: "Timestamp (UTC)", value: (r) => (r.createdAt ? new Date(r.createdAt).toISOString() : "") },
            { label: "Actor Role", key: "actorRole" },
            { label: "Actor Email", value: (r) => r.actorId?.email || "" },
            { label: "Category", key: "category" },
            { label: "Action", key: "action" },
            { label: "Severity", key: "severity" },
            { label: "Result", value: (r) => r.result || "success" },
            { label: "Target Type", key: "targetType" },
            { label: "Target ID", key: "targetId" },
            { label: "Request ID", key: "requestId" },
            { label: "Reason", value: (r) => r.reason || "" },
            { label: "Summary", key: "summary" }
        ],
        items
    );
}

const DEFAULT_PLATFORM_SETTINGS = {
    key: "default",
    platformName: "TalentIQ",
    supportEmail: "",
    maintenanceBannerEnabled: false,
    maintenanceBannerMessage: "",
    auditRetentionDays: 365,
    usageRetentionDays: 180,
    notifications: {
        onOrganizationRegistration: true,
        onPaymentFailure: true,
        onSecurityEvents: true
    },
    assessmentDefaults: {
        enabled: false,
        passingScorePercent: 70,
        discountPercentOnPass: 0,
        maxAttemptsPerMonth: 3
    }
};

async function getPlatformSettings() {
    const doc = await PlatformSetting.findOne({ key: "default" }).lean();
    return {
        settings: doc || DEFAULT_PLATFORM_SETTINGS,
        persisted: Boolean(doc),
        subscriptionConfig: {
            candidatePlans: listPublicPlans(),
            razorpayMode: "test_mode_locked",
            note: "Razorpay credentials remain strictly server-side in environment variables and in TEST MODE."
        }
    };
}

async function updatePlatformSettings(actor, data, requestId = "") {
    const updates = {};
    for (const field of [
        "platformName",
        "supportEmail",
        "maintenanceBannerEnabled",
        "maintenanceBannerMessage",
        "auditRetentionDays",
        "usageRetentionDays"
    ]) {
        if (data[field] !== undefined) updates[field] = data[field];
    }
    if (data.notifications) {
        for (const [k, v] of Object.entries(data.notifications)) {
            if (v !== undefined) updates[`notifications.${k}`] = v;
        }
    }
    if (data.assessmentDefaults) {
        for (const [k, v] of Object.entries(data.assessmentDefaults)) {
            if (v !== undefined) updates[`assessmentDefaults.${k}`] = v;
        }
    }
    updates.updatedBy = actor._id;

    const updated = await PlatformSetting.findOneAndUpdate(
        { key: "default" },
        { $set: updates, $setOnInsert: { key: "default" } },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    await recordAuditLog({
        actor,
        action: "settings.updated",
        category: "settings",
        targetType: "PlatformSetting",
        targetId: "default",
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated platform settings (${Object.keys(updates).filter((k) => k !== "updatedBy").join(", ")})`,
        metadata: { fieldsUpdated: Object.keys(updates).filter((k) => k !== "updatedBy").length }
    });

    return {
        settings: updated,
        persisted: true
    };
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
        subjectParticipation: [],
        difficultyPerformance: [],
        note: "AI Assessment module is scheduled for Phase 2. No assessment attempts exist yet."
    };
}

module.exports = {
    isTestPayment,
    getOverview,
    listPayments,
    getPaymentById,
    exportPaymentsCsv,
    getFinancialReport,
    listRefunds,
    recordRefund,
    listInvoices,
    generateInvoice,
    getInvoiceDownloadHtml,
    getSubscriptionsOverview,
    listUsers,
    getUserDetail,
    updateUserStatus,
    listOrganizations,
    getOrganizationDetail,
    updateOrganizationVerification,
    updateOrganizationStatus,
    listExpenses,
    createExpense,
    deleteExpense,
    getUsageAnalytics,
    listUsageEvents,
    listAuditLogs,
    exportAuditLogsCsv,
    getPlatformSettings,
    updatePlatformSettings,
    getAssessmentsOverview
};
