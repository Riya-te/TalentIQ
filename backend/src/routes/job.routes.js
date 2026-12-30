const express = require("express");
const jobController = require("../controllers/job.controller");
const applicationController = require("../controllers/application.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const { requireRecruiterPermission } = require("../middleware/requireRecruiterPermission");
const validate = require("../middleware/validate");
const {
    jobIdParamSchema,
    createJobSchema,
    updateJobSchema,
    updateJobStatusSchema,
    listJobsQuerySchema
} = require("../validators/job.validator");
const { listApplicationsQuerySchema } = require("../validators/application.validator");

const router = express.Router();

// Public / candidate browsing (always restricted to published open jobs)
router.get(
    "/",
    validate({ query: listJobsQuerySchema }),
    jobController.listPublicJobs
);
router.get(
    "/search",
    validate({ query: listJobsQuerySchema }),
    jobController.listPublicJobs
);

// Recruiter / admin org-scoped management (must be declared BEFORE /:jobId)
router.get(
    "/manage",
    authenticate,
    authorize("admin", "recruiter"),
    validate({ query: listJobsQuerySchema }),
    jobController.listOrganizationJobs
);
router.post(
    "/",
    authenticate,
    authorize("admin", "recruiter"),
    requireRecruiterPermission("canManageJobs"),
    validate({ body: createJobSchema }),
    jobController.createJob
);

// Public single published job details
router.get(
    "/:jobId/public",
    validate({ params: jobIdParamSchema }),
    jobController.getPublicJob
);

// Recruiter / admin job applications list
router.get(
    "/:jobId/applications",
    authenticate,
    authorize("admin", "recruiter"),
    validate({ params: jobIdParamSchema, query: listApplicationsQuerySchema }),
    applicationController.listJobApplications
);

// Recruiter / admin org-scoped single job operations
router.get(
    "/:jobId",
    authenticate,
    authorize("admin", "recruiter"),
    validate({ params: jobIdParamSchema }),
    jobController.getOrganizationJob
);
router.patch(
    "/:jobId",
    authenticate,
    authorize("admin", "recruiter"),
    requireRecruiterPermission("canManageJobs"),
    validate({ params: jobIdParamSchema, body: updateJobSchema }),
    jobController.updateJob
);
router.patch(
    "/:jobId/status",
    authenticate,
    authorize("admin", "recruiter"),
    requireRecruiterPermission("canManageJobs"),
    validate({ params: jobIdParamSchema, body: updateJobStatusSchema }),
    jobController.updateJobStatus
);
router.delete(
    "/:jobId",
    authenticate,
    authorize("admin", "recruiter"),
    requireRecruiterPermission("canManageJobs"),
    validate({ params: jobIdParamSchema }),
    jobController.deleteJob
);

module.exports = router;
