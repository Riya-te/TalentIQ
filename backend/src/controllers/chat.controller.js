const chatService = require("../services/chat.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function createConversation(req, res) {
    const conversation = await chatService.createConversation(req.user, req.body);
    return sendCreated(res, { conversation }, "Conversation created");
}

async function listConversations(req, res) {
    const result = await chatService.listConversations(req.user, req.validatedQuery);
    return sendPaginated(res, result);
}

async function getConversation(req, res) {
    const conversation = await chatService.getOwnedConversation(req.user, req.params.conversationId);
    return sendSuccess(res, { statusCode: 200, data: { conversation } });
}

async function sendMessage(req, res) {
    const data = await chatService.sendMessage(
        req.user,
        req.params.conversationId,
        req.body.content
    );
    return sendSuccess(res, { statusCode: 200, data });
}

async function regenerateLastResponse(req, res) {
    const data = await chatService.regenerateLastResponse(req.user, req.params.conversationId);
    return sendSuccess(res, { statusCode: 200, data });
}

async function deleteConversation(req, res) {
    const result = await chatService.deleteConversation(req.user, req.params.conversationId);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Conversation deleted",
        data: result
    });
}

module.exports = {
    createConversation,
    listConversations,
    getConversation,
    sendMessage,
    regenerateLastResponse,
    deleteConversation
};
