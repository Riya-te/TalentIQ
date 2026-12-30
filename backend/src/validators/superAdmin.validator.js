const { z } = require("zod");

// Keep validator enum literals self-contained so partial Jest mocks of Mongoose
// models do not cause Zod enum initialization failures at route import time.
const USER_ROLES = ["super_admin", "admin", "recruiter", "candidate"];
const USER_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_VERIFICATION_STATUSES = ["unverified", "pending", "verified"];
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
    .strict();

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
    environment: z.enum(["test", "live"]).optional()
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
        notes: z.string().trim().max(500).optional()
    })
    .strict();

const listAuditLogsQuerySchema = paginationQuerySchema.extend({
    category: z
        .enum(["user", "organization", "payment", "refund", "expense", "subscription", "security", "system"])
        .optional(),
    severity: z.enum(["info", "warning", "critical"]).optional()
});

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
    createRefundSchema,
    createExpenseSchema,
    listAuditLogsQuerySchema,
    listExpensesQuerySchema
};
