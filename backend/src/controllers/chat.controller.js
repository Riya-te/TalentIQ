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

function createDisconnectAbortController(res) {
    const controller = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) {
            controller.abort();
        }
    };
    res.on("close", onClose);
    return {
        signal: controller.signal,
        cleanup: () => res.removeListener("close", onClose)
    };
}

async function sendMessage(req, res) {
    const { signal, cleanup } = createDisconnectAbortController(res);
    try {
        const data = await chatService.sendMessage(
            req.user,
            req.params.conversationId,
            req.body.content,
            { signal }
        );
        return sendSuccess(res, { statusCode: 200, data });
    } finally {
        cleanup();
    }
}

async function regenerateLastResponse(req, res) {
    const { signal, cleanup } = createDisconnectAbortController(res);
    try {
        const data = await chatService.regenerateLastResponse(
            req.user,
            req.params.conversationId,
            { signal }
        );
        return sendSuccess(res, { statusCode: 200, data });
    } finally {
        cleanup();
    }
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
