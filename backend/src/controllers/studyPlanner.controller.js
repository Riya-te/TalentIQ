const studyPlannerService = require("../services/studyPlanner.service");
const { sendSuccess, sendCreated } = require("../utils/apiResponse");

async function listTopics(req, res) {
    const data = await studyPlannerService.listTopics(req.user, req.validatedQuery);
    return sendSuccess(res, { statusCode: 200, data });
}

async function createTopic(req, res) {
    const data = await studyPlannerService.createTopic(req.user, req.body);
    return sendCreated(res, data, "Study topic created");
}

async function updateTopic(req, res) {
    const data = await studyPlannerService.updateTopic(
        req.user,
        req.params.topicId,
        req.body
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Study topic updated",
        data
    });
}

async function deleteTopic(req, res) {
    const data = await studyPlannerService.deleteTopic(req.user, req.params.topicId);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Study topic deleted",
        data
    });
}

module.exports = {
    listTopics,
    createTopic,
    updateTopic,
    deleteTopic
};
