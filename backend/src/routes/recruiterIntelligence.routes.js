const express = require("express");
const recruiterIntelligenceController = require("../controllers/recruiterIntelligence.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    jobIdParamSchema,
    rankingQuerySchema,
    compareApplicationsSchema
} = require("../validators/recruiterIntelligence.validator");

const router = express.Router();

// Strictly authenticated, organization-scoped recruiter/admin endpoints.
// No Gemini / LLM calls are used for any endpoint in this router.
router.use(authenticate, authorize("admin", "recruiter"));

router.get("/analytics", recruiterIntelligenceController.getAnalytics);

router.get(
    "/jobs/:jobId/rankings",
    validate({ params: jobIdParamSchema, query: rankingQuerySchema }),
    recruiterIntelligenceController.rankJobCandidates
);

router.post(
    "/jobs/:jobId/compare",
    validate({ params: jobIdParamSchema, body: compareApplicationsSchema }),
    recruiterIntelligenceController.compareJobCandidates
);

module.exports = router;
