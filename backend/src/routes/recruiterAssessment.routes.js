const express = require("express");
const { z } = require("zod");
const assessmentController = require("../controllers/assessment.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const { requireRecruiterPermission } = require("../middleware/requireRecruiterPermission");
const validate = require("../middleware/validate");
const {
    listQuestionsQuerySchema,
    createQuestionSchema,
    updateQuestionSchema,
    orgCreateAssessmentSchema,
    updateAssessmentSchema,
    createAssignmentSchema
} = require("../validators/assessment.validator");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const idParam = z.object({ id: z.string().regex(objectIdRegex, "Invalid ID") });
const attemptIdParam = z.object({ attemptId: z.string().regex(objectIdRegex, "Invalid attempt ID") });

const router = express.Router();
// Recruiter-exclusive authoring, library browsing, assignment & evaluation endpoints.
// Organization Admin retains read-only oversight & optional draft publish approval via /api/v1/organization/assessments.
router.use(authenticate, authorize("recruiter"));

// Optional Global Question Bank preview (strictly answer-hidden, permission & org-policy gated)
router.get(
    "/library/questions",
    requireRecruiterPermission("canBrowseGlobalLibrary"),
    validate({ query: listQuestionsQuerySchema }),
    assessmentController.listGlobalLibrary
);

// Custom organization questions (primary operator: recruiter with canCreateQuestions)
router.get(
    "/questions",
    requireRecruiterPermission("canCreateQuestions"),
    validate({ query: listQuestionsQuerySchema }),
    assessmentController.listOrgQuestions
);
router.post(
    "/questions",
    requireRecruiterPermission("canCreateQuestions"),
    validate({ body: createQuestionSchema }),
    assessmentController.createOrgQuestion
);
router.patch(
    "/questions/:id",
    requireRecruiterPermission("canCreateQuestions"),
    validate({ params: idParam, body: updateQuestionSchema }),
    assessmentController.updateOrgQuestion
);

// Org assessment builder & lifecycle (permission-gated)
router.get("/", assessmentController.listOrgAssessments);
router.post(
    "/",
    requireRecruiterPermission("canManageOrgAssessments"),
    validate({ body: orgCreateAssessmentSchema }),
    assessmentController.createOrgAssessment
);
router.patch(
    "/:id",
    requireRecruiterPermission("canManageOrgAssessments"),
    validate({ params: idParam, body: updateAssessmentSchema }),
    assessmentController.updateOrgAssessment
);

router.get("/assignments", assessmentController.listOrgAssignments);
router.post(
    "/:id/assignments",
    requireRecruiterPermission("canAssignAssessments"),
    validate({ params: idParam, body: createAssignmentSchema }),
    assessmentController.assignAssessment
);
router.get(
    "/attempts/:attemptId/result",
    requireRecruiterPermission("canViewAssessmentResults"),
    validate({ params: attemptIdParam }),
    assessmentController.getOrgAttemptResult
);

module.exports = router;
