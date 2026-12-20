const intelligenceService = require("../services/intelligence.service");
const youtubeService = require("../services/youtube.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function listTargetRoles(_req, res) {
    const data = await intelligenceService.listTargetRoles();
    return sendSuccess(res, { statusCode: 200, data });
}

async function parseResume(req, res) {
    const analysis = await intelligenceService.parseCandidateResume(req.user, req.body?.resumeId, {
        forceOcr: Boolean(req.body?.forceOcr)
    });
    return sendCreated(res, { analysis }, "Resume parsed successfully");
}

async function analyzeSkillGap(req, res) {
    const analysis = await intelligenceService.analyzeSkillGap(req.user, req.body);
    return sendCreated(res, { analysis }, "Skill gap analysis completed");
}

async function getLatestAnalysis(req, res) {
    const analysis = await intelligenceService.getLatestAnalysis(req.user);
    return sendSuccess(res, { statusCode: 200, data: { analysis } });
}

async function listMyAnalyses(req, res) {
    const result = await intelligenceService.listMyAnalyses(req.user, req.validatedQuery);
    return sendPaginated(res, result);
}

async function getAnalysisById(req, res) {
    const analysis = await intelligenceService.getAnalysisById(req.user, req.params.analysisId);
    return sendSuccess(res, { statusCode: 200, data: { analysis } });
}

async function getYoutubeRecommendations(req, res) {
    const result = await youtubeService.searchLearningVideos(req.validatedQuery);
    return sendSuccess(res, { statusCode: 200, data: result });
}

async function createOrRefreshRoadmap(req, res) {
    const roadmap = await intelligenceService.createOrRefreshRoadmap(req.user, req.body);
    return sendCreated(res, { roadmap }, "Learning roadmap generated");
}

async function listMyRoadmaps(req, res) {
    const roadmaps = await intelligenceService.listMyRoadmaps(req.user);
    return sendSuccess(res, { statusCode: 200, data: { roadmaps } });
}

async function getRoadmapById(req, res) {
    const roadmap = await intelligenceService.getRoadmapById(req.user, req.params.roadmapId);
    return sendSuccess(res, { statusCode: 200, data: { roadmap } });
}

async function updateRoadmapItemProgress(req, res) {
    const roadmap = await intelligenceService.updateRoadmapItemProgress(
        req.user,
        req.params.roadmapId,
        req.params.itemId,
        req.body
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Learning progress updated",
        data: { roadmap }
    });
}

module.exports = {
    listTargetRoles,
    parseResume,
    analyzeSkillGap,
    getLatestAnalysis,
    listMyAnalyses,
    getAnalysisById,
    getYoutubeRecommendations,
    createOrRefreshRoadmap,
    listMyRoadmaps,
    getRoadmapById,
    updateRoadmapItemProgress
};
