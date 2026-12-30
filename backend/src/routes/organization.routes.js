const express = require("express");
const organizationController = require("../controllers/organization.controller");
const assessmentController = require("../controllers/assessment.controller");
const reportsController = require("../controllers/reports.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    objectIdParamSchema,
    updateOrganizationSchema,
    createInvitationSchema,
    updateMemberStatusSchema,
    updateMemberRoleSchema
} = require("../validators/organization.validator");
const {
    updateRecruiterPermissionsSchema,
    updateOrgPoliciesSchema
} = require("../validators/assessment.validator");

const router = express.Router();

// All organization management routes require an authenticated org admin
router.use(authenticate, authorize("admin"));

router.get("/", organizationController.getOrganization);
router.get("/overview", organizationController.getOrganizationOverview);
router.get("/reports", reportsController.getOrganizationReport);
router.get("/billing", reportsController.getOrganizationBilling);
router.patch(
    "/policies",
    validate({ body: updateOrgPoliciesSchema }),
    reportsController.updateOrganizationPolicies
);
router.patch(
    "/",
    validate({ body: updateOrganizationSchema }),
    organizationController.updateOrganization
);

router.get("/members", organizationController.listMembers);
router.get(
    "/members/:id",
    validate({ params: objectIdParamSchema }),
    organizationController.getMember
);
router.patch(
    "/members/:id/status",
    validate({ params: objectIdParamSchema, body: updateMemberStatusSchema }),
    organizationController.updateMemberStatus
);
router.patch(
    "/members/:id/role",
    validate({ params: objectIdParamSchema, body: updateMemberRoleSchema }),
    organizationController.updateMemberRole
);
router.patch(
    "/members/:id/permissions",
    validate({ params: objectIdParamSchema, body: updateRecruiterPermissionsSchema }),
    assessmentController.updateRecruiterPermissions
);

router.get("/invitations", organizationController.listInvitations);
router.post(
    "/invitations",
    validate({ body: createInvitationSchema }),
    organizationController.createInvitation
);
router.delete(
    "/invitations/:id",
    validate({ params: objectIdParamSchema }),
    organizationController.revokeInvitation
);

module.exports = router;
