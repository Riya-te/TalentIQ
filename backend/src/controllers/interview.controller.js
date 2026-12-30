const interviewService = require("../services/interview.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function scheduleInterview(req, res) {
    const interview = await interviewService.scheduleInterview(req.user, req.body, req.id);
    return sendCreated(res, { interview }, "Interview scheduled");
}

async function listOrgInterviews(req, res) {
    const result = await interviewService.listOrgInterviews(req.user, req.validatedQuery || req.query || {});
    return sendPaginated(res, result);
}

async function updateInterview(req, res) {
    const interview = await interviewService.updateOrgInterview(req.user, req.params.id, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Interview updated", data: { interview } });
}

async function submitFeedback(req, res) {
    const interview = await interviewService.submitInterviewFeedback(req.user, req.params.id, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Interview feedback recorded", data: { interview } });
}

async function listMyInterviews(req, res) {
    const interviews = await interviewService.listMyInterviews(req.user);
    return sendSuccess(res, { statusCode: 200, data: { interviews } });
}

module.exports = {
    scheduleInterview,
    listOrgInterviews,
    updateInterview,
    submitFeedback,
    listMyInterviews
};
