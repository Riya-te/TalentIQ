const express = require("express");
const { z } = require("zod");
const assessmentController = require("../controllers/assessment.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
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
router.use(authenticate, authorize("admin"));

// Global approved Question Bank (read-only preview; answers NEVER returned)
router.get(
    "/library/questions",
    validate({ query: listQuestionsQuerySchema }),
    assessmentController.listGlobalLibrary
);

// Organization custom questions
router.get(
    "/questions",
    validate({ query: listQuestionsQuerySchema }),
    assessmentController.listOrgQuestions
);
router.post(
    "/questions",
    validate({ body: createQuestionSchema }),
    assessmentController.createOrgQuestion
);
router.patch(
    "/questions/:id",
    validate({ params: idParam, body: updateQuestionSchema }),
    assessmentController.updateOrgQuestion
);
router.delete(
    "/questions/:id",
    validate({ params: idParam }),
    assessmentController.deleteOrgQuestion
);

// Org analytics & assignments (static routes before /:id)
router.get("/analytics/export", assessmentController.exportOrgAnalyticsCsv);
router.get("/analytics", assessmentController.getOrgAnalytics);
router.get("/assignments", assessmentController.listOrgAssignments);
router.get(
    "/attempts/:attemptId/result",
    validate({ params: attemptIdParam }),
    assessmentController.getOrgAttemptResult
);

// Org assessment CRUD & candidate assignment
router.get("/", assessmentController.listOrgAssessments);
router.post(
    "/",
    validate({ body: orgCreateAssessmentSchema }),
    assessmentController.createOrgAssessment
);
router.get("/:id", validate({ params: idParam }), assessmentController.getOrgAssessment);
router.patch(
    "/:id",
    validate({ params: idParam, body: updateAssessmentSchema }),
    assessmentController.updateOrgAssessment
);
router.post(
    "/:id/assignments",
    validate({ params: idParam, body: createAssignmentSchema }),
    assessmentController.assignAssessment
);

module.exports = router;
