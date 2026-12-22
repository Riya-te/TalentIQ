const mongoose = require("mongoose");

const CHAT_MODES = ["career", "study"];
const CHAT_ROLES = ["user", "assistant"];
const MAX_MESSAGES_PER_CONVERSATION = 60;

const chatMessageSchema = new mongoose.Schema(
    {
        role: {
            type: String,
            enum: CHAT_ROLES,
            required: true
        },
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: 12000
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: true }
);

const chatConversationSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        mode: {
            type: String,
            enum: CHAT_MODES,
            required: true,
            default: "career"
        },
        title: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "New Conversation"
        },
        messages: {
            type: [chatMessageSchema],
            default: []
        },
        messageCount: {
            type: Number,
            default: 0,
            min: 0
        },
        lastMessageAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        }
    }
);

chatConversationSchema.index({ userId: 1, lastMessageAt: -1 });
chatConversationSchema.index({ userId: 1, mode: 1, lastMessageAt: -1 });

const ChatConversation = mongoose.model("ChatConversation", chatConversationSchema);

module.exports = {
    ChatConversation,
    CHAT_MODES,
    CHAT_ROLES,
    MAX_MESSAGES_PER_CONVERSATION
};
