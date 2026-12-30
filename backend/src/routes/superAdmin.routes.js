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
    createRefundSchema,
    createExpenseSchema,
    listExpensesQuerySchema,
    listAuditLogsQuerySchema
} = require("../validators/superAdmin.validator");

const router = express.Router();

// Platform-owner exclusive routes: strictly blocked for candidates, recruiters, and org admins
router.use(authenticate, authorize("super_admin"));

router.get("/overview", superAdminController.getOverview);

router.get(
    "/payments",
    validate({ query: listPaymentsQuerySchema }),
    superAdminController.listPayments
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
router.get("/subscriptions", superAdminController.getSubscriptions);

router.get(
    "/users",
    validate({ query: listUsersQuerySchema }),
    superAdminController.listUsers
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

router.get("/usage", superAdminController.getUsage);
router.get("/assessments", superAdminController.getAssessments);
router.get(
    "/audit-logs",
    validate({ query: listAuditLogsQuerySchema }),
    superAdminController.listAuditLogs
);

module.exports = router;
