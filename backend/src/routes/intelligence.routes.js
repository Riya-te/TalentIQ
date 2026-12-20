const express = require("express");
const { rateLimit } = require("express-rate-limit");
const intelligenceController = require("../controllers/intelligence.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    parseResumeBodySchema,
    analyzeSkillGapSchema,
    analysisIdParamSchema,
    listAnalysesQuerySchema,
    youtubeSearchQuerySchema,
    createRoadmapSchema,
    roadmapIdParamSchema,
    roadmapItemParamSchema,
    updateRoadmapItemSchema
} = require("../validators/intelligence.validator");

const router = express.Router();

// Dedicated quota-protection limiter for YouTube Data API v3 proxy
const youtubeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        error: {
            code: "YOUTUBE_RATE_LIMITED",
            message: "Too many learning video requests. Please wait a few minutes and try again."
        }
    }
});

// All Resume Intelligence endpoints require authenticated candidate ownership
router.use(authenticate, authorize("candidate"));

router.get("/roles", intelligenceController.listTargetRoles);

router.post(
    "/parse",
    validate({ body: parseResumeBodySchema }),
    intelligenceController.parseResume
);

router.post(
    "/analyze",
    validate({ body: analyzeSkillGapSchema }),
    intelligenceController.analyzeSkillGap
);

router.get(
    "/analyses",
    validate({ query: listAnalysesQuerySchema }),
    intelligenceController.listMyAnalyses
);
router.get("/analyses/latest", intelligenceController.getLatestAnalysis);
router.get(
    "/analyses/:analysisId",
    validate({ params: analysisIdParamSchema }),
    intelligenceController.getAnalysisById
);

router.get(
    "/youtube",
    youtubeLimiter,
    validate({ query: youtubeSearchQuerySchema }),
    intelligenceController.getYoutubeRecommendations
);

router.post(
    "/roadmaps",
    validate({ body: createRoadmapSchema }),
    intelligenceController.createOrRefreshRoadmap
);
router.get("/roadmaps", intelligenceController.listMyRoadmaps);
router.get(
    "/roadmaps/:roadmapId",
    validate({ params: roadmapIdParamSchema }),
    intelligenceController.getRoadmapById
);
router.patch(
    "/roadmaps/:roadmapId/items/:itemId",
    validate({ params: roadmapItemParamSchema, body: updateRoadmapItemSchema }),
    intelligenceController.updateRoadmapItemProgress
);

module.exports = router;
