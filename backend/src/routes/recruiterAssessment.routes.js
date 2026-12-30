const express = require("express");
const { z } = require("zod");
const assessmentController = require("../controllers/assessment.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const { requireRecruiterPermission } = require("../middleware/requireRecruiterPermission");
const validate = require("../middleware/validate");
const { createAssignmentSchema } = require("../validators/assessment.validator");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const idParam = z.object({ id: z.string().regex(objectIdRegex, "Invalid assessment ID") });
const attemptIdParam = z.object({ attemptId: z.string().regex(objectIdRegex, "Invalid attempt ID") });

const router = express.Router();
router.use(authenticate, authorize("recruiter", "admin"));

router.get("/", assessmentController.listOrgAssessments);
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
