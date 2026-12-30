const express = require("express");
const superAdminController = require("../controllers/superAdmin.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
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
    listExpensesQuerySchema,
    listAuditLogsQuerySchema,
    usageQuerySchema,
    listUsageEventsQuerySchema,
    updateSettingsSchema
} = require("../validators/superAdmin.validator");

const router = express.Router();

// Platform-owner exclusive routes: strictly blocked for candidates, recruiters, and org admins
router.use(authenticate, authorize("super_admin"));

router.get("/overview", superAdminController.getOverview);
router.get("/reports/financial", superAdminController.getFinancialReport);

router.get(
    "/payments/export",
    validate({ query: listPaymentsQuerySchema }),
    superAdminController.exportPayments
);
router.get(
    "/payments",
    validate({ query: listPaymentsQuerySchema }),
    superAdminController.listPayments
);
router.get(
    "/payments/:id",
    validate({ params: objectIdParamSchema }),
    superAdminController.getPaymentDetail
);
router.get(
    "/refunds",
    validate({ query: paginationQuerySchema }),
    superAdminController.listRefunds
);
router.post(
    "/refunds",
    validate({ body: createRefundSchema }),
    superAdminController.recordRefund
);
router.get(
    "/invoices",
    validate({ query: paginationQuerySchema }),
    superAdminController.listInvoices
);
router.post(
    "/invoices/generate",
    validate({ body: generateInvoiceSchema }),
    superAdminController.generateInvoice
);
router.get(
    "/invoices/:id/download",
    validate({ params: objectIdParamSchema }),
    superAdminController.downloadInvoice
);
router.get(
    "/subscriptions",
    validate({ query: listSubscriptionsQuerySchema }),
    superAdminController.getSubscriptions
);

router.get(
    "/users",
    validate({ query: listUsersQuerySchema }),
    superAdminController.listUsers
);
router.get(
    "/users/:id",
    validate({ params: objectIdParamSchema }),
    superAdminController.getUserDetail
);
router.patch(
    "/users/:id/status",
    validate({ params: objectIdParamSchema, body: updateUserStatusSchema }),
    superAdminController.updateUserStatus
);

router.get(
    "/organizations",
    validate({ query: listOrganizationsQuerySchema }),
    superAdminController.listOrganizations
);
router.get(
    "/organizations/:id",
    validate({ params: objectIdParamSchema }),
    superAdminController.getOrganizationDetail
);
router.patch(
    "/organizations/:id/verification",
    validate({ params: objectIdParamSchema, body: updateOrganizationVerificationSchema }),
    superAdminController.updateOrganizationVerification
);
router.patch(
    "/organizations/:id/status",
    validate({ params: objectIdParamSchema, body: updateOrganizationStatusSchema }),
    superAdminController.updateOrganizationStatus
);

router.get(
    "/expenses",
    validate({ query: listExpensesQuerySchema }),
    superAdminController.listExpenses
);
router.post(
    "/expenses",
    validate({ body: createExpenseSchema }),
    superAdminController.createExpense
);
router.delete(
    "/expenses/:id",
    validate({ params: objectIdParamSchema }),
    superAdminController.deleteExpense
);

router.get(
    "/usage",
    validate({ query: usageQuerySchema }),
    superAdminController.getUsage
);
router.get(
    "/usage/events",
    validate({ query: listUsageEventsQuerySchema }),
    superAdminController.listUsageEvents
);
router.get("/assessments", superAdminController.getAssessments);

// Strictly append-only audit log endpoints (never expose PUT/PATCH/DELETE)
router.get(
    "/audit-logs/export",
    validate({ query: listAuditLogsQuerySchema }),
    superAdminController.exportAuditLogs
);
router.get(
    "/audit-logs",
    validate({ query: listAuditLogsQuerySchema }),
    superAdminController.listAuditLogs
);

router.get("/settings", superAdminController.getSettings);
router.patch(
    "/settings",
    validate({ body: updateSettingsSchema }),
    superAdminController.updateSettings
);

module.exports = router;
