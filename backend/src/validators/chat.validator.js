const { z } = require("zod");
const { CHAT_MODES } = require("../models/ChatConversation");

const objectIdString = z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid conversation identifier");

const createConversationSchema = z
    .object({
        mode: z.enum(CHAT_MODES).default("career"),
        title: z.string().trim().min(1).max(120).optional()
    })
    .strict();

const listConversationsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    mode: z.enum(CHAT_MODES).optional()
});

const conversationIdParamSchema = z.object({
    conversationId: objectIdString
});

const sendMessageSchema = z
    .object({
        content: z
            .string()
            .trim()
            .min(1, "Message cannot be empty")
            .max(2000, "Message must be 2000 characters or fewer")
    })
    .strict();

module.exports = {
    createConversationSchema,
    listConversationsQuerySchema,
    conversationIdParamSchema,
    sendMessageSchema
};
