const express = require("express");
const { z } = require("zod");
const interviewController = require("../controllers/interview.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    createInterviewSchema,
    updateInterviewSchema,
    interviewFeedbackSchema
} = require("../validators/assessment.validator");

const idParam = z.object({ id: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid interview ID") });

const router = express.Router();
router.use(authenticate);

// Candidate view (strictly excludes internal feedback & notes)
router.get("/my", authorize("candidate"), interviewController.listMyInterviews);

// Recruiter / Org Admin hiring workflow (strictly scoped by organizationId)
router.post(
    "/",
    authorize("recruiter", "admin"),
    validate({ body: createInterviewSchema }),
    interviewController.scheduleInterview
);
router.get("/", authorize("recruiter", "admin"), interviewController.listOrgInterviews);
router.patch(
    "/:id",
    authorize("recruiter", "admin"),
    validate({ params: idParam, body: updateInterviewSchema }),
    interviewController.updateInterview
);
router.post(
    "/:id/feedback",
    authorize("recruiter", "admin"),
    validate({ params: idParam, body: interviewFeedbackSchema }),
    interviewController.submitFeedback
);

module.exports = router;
