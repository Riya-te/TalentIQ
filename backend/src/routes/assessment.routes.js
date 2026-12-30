const express = require("express");
const { z } = require("zod");
const assessmentController = require("../controllers/assessment.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const { createLimiter } = require("../middleware/rateLimiter");
const {
    listPublicAssessmentsQuerySchema,
    startAttemptSchema,
    saveAnswersSchema,
    submitAttemptSchema
} = require("../validators/assessment.validator");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const idParam = z.object({ id: z.string().regex(objectIdRegex, "Invalid assessment ID") });
const attemptIdParam = z.object({ attemptId: z.string().regex(objectIdRegex, "Invalid attempt ID") });

const startLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    code: "ASSESSMENT_START_RATE_LIMIT",
    message: "Too many assessment start attempts. Please wait a moment."
});
const autosaveLimiter = createLimiter({
    windowMs: 5 * 60 * 1000,
    limit: 180,
    code: "ASSESSMENT_SAVE_RATE_LIMIT",
    message: "Too many autosave requests. Please pause briefly."
});

const router = express.Router();
router.use(authenticate, authorize("candidate"));

// Static sub-routes MUST stay above /:id
router.get("/coupons", assessmentController.listMyCoupons);
router.get("/attempts", assessmentController.listMyAttempts);
router.put(
    "/attempts/:attemptId/answers",
    autosaveLimiter,
    validate({ params: attemptIdParam, body: saveAnswersSchema }),
    assessmentController.saveAnswers
);
router.post(
    "/attempts/:attemptId/submit",
    validate({ params: attemptIdParam, body: submitAttemptSchema }),
    assessmentController.submitAttempt
);
router.get(
    "/attempts/:attemptId/result",
    validate({ params: attemptIdParam }),
    assessmentController.getMyAttemptResult
);

router.get(
    "/",
    validate({ query: listPublicAssessmentsQuerySchema }),
    assessmentController.listAvailable
);
router.get(
    "/:id",
    validate({ params: idParam }),
    assessmentController.getDetails
);
router.post(
    "/:id/start",
    startLimiter,
    validate({ params: idParam, body: startAttemptSchema }),
    assessmentController.startAttempt
);

module.exports = router;
