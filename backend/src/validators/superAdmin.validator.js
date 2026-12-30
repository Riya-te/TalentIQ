const { z } = require("zod");

// Keep validator enum literals self-contained so partial Jest mocks of Mongoose
// models do not cause Zod enum initialization failures at route import time.
const USER_ROLES = ["super_admin", "admin", "recruiter", "candidate"];
const USER_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"];
const PAYMENT_STATUSES = ["created", "verified", "captured", "failed", "refunded"];
const EXPENSE_CATEGORIES = [
    "hosting",
    "database",
    "ai_api",
    "ml_service",
    "storage",
    "payment_fees",
    "domain",
    "other"
];
const EXPENSE_ENTRY_SOURCES = ["manual", "imported"];
const USAGE_SERVICES = ["gemini_api", "ml_service", "storage", "youtube_api", "database"];
const USAGE_STATUSES = ["success", "error", "fallback"];
const AUDIT_CATEGORIES = [
    "auth",
    "user",
    "organization",
    "payment",
    "refund",
    "expense",
    "subscription",
    "settings",
    "security",
    "system"
];
const AUDIT_SEVERITIES = ["info", "warning", "critical"];
const AUDIT_RESULTS = ["success", "failure"];
const dateStrRegex = /^\d{4}-\d{2}-\d{2}$/;

const objectIdParamSchema = z.object({
    id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid resource ID")
});

const paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(120).optional()
});

const listUsersQuerySchema = paginationQuerySchema.extend({
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional()
});

const updateUserStatusSchema = z
    .object({
        status: z.enum(USER_STATUSES),
        reason: z.string().trim().max(300).optional()
    })
    .strict()
    .refine(
        (val) => val.status !== "suspended" || (typeof val.reason === "string" && val.reason.trim().length >= 3),
        { message: "A reason (at least 3 characters) is required when suspending an account.", path: ["reason"] }
    );

const listOrganizationsQuerySchema = paginationQuerySchema.extend({
    status: z.enum(ORGANIZATION_STATUSES).optional(),
    verificationStatus: z.enum(ORGANIZATION_VERIFICATION_STATUSES).optional()
});

const updateOrganizationVerificationSchema = z
    .object({
        verificationStatus: z.enum(ORGANIZATION_VERIFICATION_STATUSES),
        notes: z.string().trim().max(300).optional()
    })
    .strict();

const updateOrganizationStatusSchema = z
    .object({
        status: z.enum(ORGANIZATION_STATUSES),
        reason: z.string().trim().max(300).optional()
    })
    .strict();

const listPaymentsQuerySchema = paginationQuerySchema.extend({
    status: z.enum(PAYMENT_STATUSES).optional(),
    billingScope: z.enum(["candidate", "organization"]).optional(),
    environment: z.enum(["test", "live"]).optional(),
    startDate: z.string().trim().regex(dateStrRegex, "startDate must be YYYY-MM-DD").optional(),
    endDate: z.string().trim().regex(dateStrRegex, "endDate must be YYYY-MM-DD").optional()
});

const generateInvoiceSchema = z
    .object({
        paymentId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid payment ID")
    })
    .strict();

const listSubscriptionsQuerySchema = paginationQuerySchema.extend({
    status: z.enum(["active", "expired", "pending", "cancelled"]).optional(),
    billingScope: z.enum(["candidate", "organization"]).optional()
});

const createRefundSchema = z
    .object({
        paymentId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid payment ID"),
        amountInr: z.coerce.number().positive().max(1000000).optional(),
        reason: z.string().trim().min(3, "Refund reason is required").max(400)
    })
    .strict();

const createExpenseSchema = z
    .object({
        title: z.string().trim().min(2).max(160),
        category: z.enum(EXPENSE_CATEGORIES),
        amountInr: z.coerce.number().min(0).max(100000000),
        periodMonth: z.string().trim().regex(/^\d{4}-\d{2}$/, "periodMonth must be YYYY-MM"),
        isEstimated: z.boolean().default(true),
        entrySource: z.enum(EXPENSE_ENTRY_SOURCES).default("manual"),
        pricingSource: z.string().trim().max(200).optional(),
        pricingEffectiveDate: z
            .string()
            .trim()
            .regex(/^(\d{4}-\d{2}-\d{2})?$/, "pricingEffectiveDate must be YYYY-MM-DD")
            .optional(),
        notes: z.string().trim().max(500).optional()
    })
    .strict();

const usageFilterFields = {
    startDate: z.string().trim().regex(dateStrRegex, "startDate must be YYYY-MM-DD").optional(),
    endDate: z.string().trim().regex(dateStrRegex, "endDate must be YYYY-MM-DD").optional(),
    service: z.enum(USAGE_SERVICES).optional(),
    feature: z.string().trim().min(1).max(80).optional(),
    status: z.enum(USAGE_STATUSES).optional()
};

const usageQuerySchema = z.object({
    ...usageFilterFields,
    granularity: z.enum(["day", "month"]).default("day")
});

const listUsageEventsQuerySchema = paginationQuerySchema.extend(usageFilterFields);

const listAuditLogsQuerySchema = paginationQuerySchema.extend({
    category: z.enum(AUDIT_CATEGORIES).optional(),
    severity: z.enum(AUDIT_SEVERITIES).optional(),
    result: z.enum(AUDIT_RESULTS).optional(),
    actorId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid actor ID").optional(),
    startDate: z.string().trim().regex(dateStrRegex, "startDate must be YYYY-MM-DD").optional(),
    endDate: z.string().trim().regex(dateStrRegex, "endDate must be YYYY-MM-DD").optional()
});

const updateSettingsSchema = z
    .object({
        platformName: z.string().trim().min(2).max(80).optional(),
        supportEmail: z
            .string()
            .trim()
            .max(120)
            .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid support email")
            .optional(),
        maintenanceBannerEnabled: z.boolean().optional(),
        maintenanceBannerMessage: z.string().trim().max(240).optional(),
        auditRetentionDays: z.coerce.number().int().min(30).max(3650).optional(),
        usageRetentionDays: z.coerce.number().int().min(7).max(1825).optional(),
        notifications: z
            .object({
                onOrganizationRegistration: z.boolean().optional(),
                onPaymentFailure: z.boolean().optional(),
                onSecurityEvents: z.boolean().optional()
            })
            .strict()
            .optional(),
        assessmentDefaults: z
            .object({
                enabled: z.boolean().optional(),
                passingScorePercent: z.coerce.number().min(0).max(100).optional(),
                discountPercentOnPass: z.coerce.number().min(0).max(50).optional(),
                maxAttemptsPerMonth: z.coerce.number().int().min(1).max(20).optional()
            })
            .strict()
            .optional()
    })
    .strict();

const listExpensesQuerySchema = paginationQuerySchema.extend({
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    periodMonth: z.string().trim().regex(/^\d{4}-\d{2}$/).optional()
});

module.exports = {
    objectIdParamSchema,
    paginationQuerySchema,
    listUsersQuerySchema,
    updateUserStatusSchema,
    listOrganizationsQuerySchema,
    updateOrganizationVerificationSchema,
    updateOrganizationStatusSchema,
    listPaymentsQuerySchema,
    generateInvoiceSchema,
    listSubscriptionsQuerySchema,
    createRefundSchema,
    createExpenseSchema,
    listAuditLogsQuerySchema,
    listExpensesQuerySchema,
    usageQuerySchema,
    listUsageEventsQuerySchema,
    updateSettingsSchema
};
