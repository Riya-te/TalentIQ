const recruiterIntelligenceService = require("../services/recruiterIntelligence.service");
const { sendSuccess } = require("../utils/apiResponse");

async function getAnalytics(req, res) {
    const data = await recruiterIntelligenceService.getRecruiterAnalytics(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function rankJobCandidates(req, res) {
    const data = await recruiterIntelligenceService.rankJobCandidates(
        req.user,
        req.params.jobId,
        req.validatedQuery
    );
    return sendSuccess(res, { statusCode: 200, data });
}

async function compareJobCandidates(req, res) {
    const data = await recruiterIntelligenceService.compareJobCandidates(
        req.user,
        req.params.jobId,
        req.body.applicationIds
    );
    return sendSuccess(res, { statusCode: 200, data });
}

module.exports = {
    getAnalytics,
    rankJobCandidates,
    compareJobCandidates
};
