const express = require("express");
const superAdminController = require("../controllers/superAdmin.controller");
const reportsController = require("../controllers/reports.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const { createLimiter } = require("../middleware/rateLimiter");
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
const {
    generateQuestionsSchema,
    createQuestionSchema,
    updateQuestionSchema,
    listQuestionsQuerySchema,
    createAssessmentSchema,
    updateAssessmentSchema,
    updateAssessmentConfigSchema
} = require("../validators/assessment.validator");

const aiGenLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    code: "AI_GEN_RATE_LIMIT_EXCEEDED",
    message: "Too many AI question generation requests. Please wait before generating another batch."
});

const router = express.Router();

// Platform-owner exclusive routes: strictly blocked for candidates, recruiters, and org admins
router.use(authenticate, authorize("super_admin"));

router.get("/overview", superAdminController.getOverview);
router.get("/reports/financial", superAdminController.getFinancialReport);
router.get("/reports/organizations", reportsController.getConsolidatedOrgReport);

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
// Static assessment sub-routes MUST remain above /assessments/:id
router.get(
    "/assessments/questions",
    validate({ query: listQuestionsQuerySchema }),
    superAdminController.listAssessmentQuestions
);
router.post(
    "/assessments/questions/generate",
    aiGenLimiter,
    validate({ body: generateQuestionsSchema }),
    superAdminController.generateAssessmentQuestions
);
router.post(
    "/assessments/questions",
    validate({ body: createQuestionSchema }),
    superAdminController.createAssessmentQuestion
);
router.patch(
    "/assessments/questions/:id",
    validate({ params: objectIdParamSchema, body: updateQuestionSchema }),
    superAdminController.updateAssessmentQuestion
);
router.delete(
    "/assessments/questions/:id",
    validate({ params: objectIdParamSchema }),
    superAdminController.deleteAssessmentQuestion
);
router.get("/assessments/analytics", superAdminController.getAssessmentAnalytics);
router.get(
    "/assessments/discounts",
    validate({ query: paginationQuerySchema }),
    superAdminController.getAssessmentDiscounts
);
router.get("/assessments/configuration", superAdminController.getAssessmentConfiguration);
router.patch(
    "/assessments/configuration",
    validate({ body: updateAssessmentConfigSchema }),
    superAdminController.updateAssessmentConfiguration
);
router.get("/assessments", superAdminController.getAssessments);
router.post(
    "/assessments",
    validate({ body: createAssessmentSchema }),
    superAdminController.createAssessment
);
router.patch(
    "/assessments/:id",
    validate({ params: objectIdParamSchema, body: updateAssessmentSchema }),
    superAdminController.updateAssessment
);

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
