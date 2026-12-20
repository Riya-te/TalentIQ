const express = require("express");
const applicationController = require("../controllers/application.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    applicationIdParamSchema,
    createApplicationSchema,
    updateApplicationStatusSchema,
    updateRecruiterNotesSchema,
    listApplicationsQuerySchema
} = require("../validators/application.validator");

const router = express.Router();

router.use(authenticate);

// Candidate self-service (declare /me BEFORE /:applicationId)
router.post(
    "/",
    authorize("candidate"),
    validate({ body: createApplicationSchema }),
    applicationController.applyToJob
);
router.get(
    "/me",
    authorize("candidate"),
    validate({ query: listApplicationsQuerySchema }),
    applicationController.listMyApplications
);

// Shared authorized read (service strips recruiterNotes for candidates, enforces org scope for recruiters/admins)
router.get(
    "/:applicationId",
    validate({ params: applicationIdParamSchema }),
    applicationController.getApplication
);

// Candidate withdrawal
router.patch(
    "/:applicationId/withdraw",
    authorize("candidate"),
    validate({ params: applicationIdParamSchema }),
    applicationController.withdrawApplication
);

// Recruiter / admin org-scoped workflow updates
router.patch(
    "/:applicationId/status",
    authorize("admin", "recruiter"),
    validate({ params: applicationIdParamSchema, body: updateApplicationStatusSchema }),
    applicationController.updateApplicationStatus
);
router.patch(
    "/:applicationId/notes",
    authorize("admin", "recruiter"),
    validate({ params: applicationIdParamSchema, body: updateRecruiterNotesSchema }),
    applicationController.updateRecruiterNotes
);

module.exports = router;
