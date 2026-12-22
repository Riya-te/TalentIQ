const express = require("express");
const { rateLimit } = require("express-rate-limit");
const chatController = require("../controllers/chat.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    createConversationSchema,
    listConversationsQuerySchema,
    conversationIdParamSchema,
    sendMessageSchema
} = require("../validators/chat.validator");

const router = express.Router();

// Dedicated per-user limiter to protect Gemini API quota & prevent abuse
const chatMessageLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?._id ? `chat:${String(req.user._id)}` : "chat:anon"),
    message: {
        success: false,
        error: {
            code: "CHAT_RATE_LIMITED",
            message: "Too many AI Companion messages. Please wait a minute and try again."
        }
    }
});

// All AI Companion endpoints require authenticated candidate ownership
router.use(authenticate, authorize("candidate"));

router.post(
    "/conversations",
    validate({ body: createConversationSchema }),
    chatController.createConversation
);

router.get(
    "/conversations",
    validate({ query: listConversationsQuerySchema }),
    chatController.listConversations
);

router.get(
    "/conversations/:conversationId",
    validate({ params: conversationIdParamSchema }),
    chatController.getConversation
);

router.post(
    "/conversations/:conversationId/messages",
    chatMessageLimiter,
    validate({ params: conversationIdParamSchema, body: sendMessageSchema }),
    chatController.sendMessage
);

router.post(
    "/conversations/:conversationId/regenerate",
    chatMessageLimiter,
    validate({ params: conversationIdParamSchema }),
    chatController.regenerateLastResponse
);

router.delete(
    "/conversations/:conversationId",
    validate({ params: conversationIdParamSchema }),
    chatController.deleteConversation
);

module.exports = router;
