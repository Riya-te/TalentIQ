const candidateService = require("../services/candidate.service");
const { sendSuccess } = require("../utils/apiResponse");

async function getMyProfile(req, res) {
    const profile = await candidateService.getMyProfile(req.user);
    return sendSuccess(res, { statusCode: 200, data: { profile } });
}

async function updateMyProfile(req, res) {
    const profile = await candidateService.updateMyProfile(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Candidate profile updated successfully",
        data: { profile }
    });
}

async function getCandidateForRecruiter(req, res) {
    const profile = await candidateService.getCandidateProfileForRecruiter(
        req.user,
        req.params.candidateId
    );
    return sendSuccess(res, { statusCode: 200, data: { profile } });
}

module.exports = {
    getMyProfile,
    updateMyProfile,
    getCandidateForRecruiter
};
