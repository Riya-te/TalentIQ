const {
    ChatConversation,
    MAX_MESSAGES_PER_CONVERSATION
} = require("../models/ChatConversation");
const { ResumeAnalysis } = require("../models/ResumeAnalysis");
const { LearningRoadmap } = require("../models/LearningRoadmap");
const {
    buildCareerSystemInstruction,
    buildStudySystemInstruction
} = require("../config/chatPrompts");
const llmProvider = require("./llmProvider.service");
const AppError = require("../utils/AppError");
const { parsePagination } = require("../utils/pagination");

const MAX_CONTEXT_MESSAGES = 16;
const MAX_CAREER_CONTEXT_CHARS = 1200;
const CAREER_CONTEXT_DB_TIMEOUT_MS = 3000;

function withOptionalMaxTimeMS(query, ms) {
    if (query && typeof query.maxTimeMS === "function") {
        return query.maxTimeMS(ms);
    }
    return query;
}

/**
 * Builds a concise, privacy-safe read-only context summary strictly for the
 * authenticated candidate in Career Mode. Never reads another user's records,
 * never includes contact info or raw resume dumps, and never duplicates ML logic.
 */
async function buildCareerContext(userId) {
    const analysisQuery = withOptionalMaxTimeMS(
        ResumeAnalysis.findOne({ userId })
            .sort({ createdAt: -1 })
            .select("processingStatus parserSource extractedData.skills extractedData.wordCount targetRole skillGapAnalysis lexicalAnalysis"),
        CAREER_CONTEXT_DB_TIMEOUT_MS
    );
    const roadmapQuery = withOptionalMaxTimeMS(
        LearningRoadmap.findOne({ userId })
            .sort({ createdAt: -1 })
            .select("targetRoleTitle items.skill items.priority items.status"),
        CAREER_CONTEXT_DB_TIMEOUT_MS
    );

    const [latestAnalysis, latestRoadmap] = await Promise.all([
        analysisQuery.lean().catch(() => null),
        roadmapQuery.lean().catch(() => null)
    ]);

    const lines = [];

    if (latestAnalysis) {
        const skills = Array.isArray(latestAnalysis.extractedData?.skills)
            ? latestAnalysis.extractedData.skills.slice(0, 25)
            : [];
        lines.push(`Resume status: ${latestAnalysis.processingStatus || "unknown"}`);
        if (skills.length > 0) {
            lines.push(`Skills in resume: ${skills.join(", ")}`);
        }
        if (latestAnalysis.targetRole?.title) {
            lines.push(`Target role: ${latestAnalysis.targetRole.title}`);
        }
        const gap = latestAnalysis.skillGapAnalysis;
        if (gap && typeof gap.matchScore === "number") {
            lines.push(
                `Skill coverage: ${gap.matchScore}%` +
                (gap.requiredCoverage ? ` (req ${gap.requiredCoverage.matched}/${gap.requiredCoverage.total}` : "") +
                (gap.preferredCoverage ? `, pref ${gap.preferredCoverage.matched}/${gap.preferredCoverage.total})` : gap.requiredCoverage ? ")" : "")
            );
            const missingReq = (gap.missingRequiredSkills || []).map((s) => s.skill).slice(0, 10);
            const missingPref = (gap.missingPreferredSkills || []).map((s) => s.skill).slice(0, 10);
            if (missingReq.length > 0) {
                lines.push(`Required not in resume (do not assume unknown): ${missingReq.join(", ")}`);
            }
            if (missingPref.length > 0) {
                lines.push(`Preferred not in resume (do not assume unknown): ${missingPref.join(", ")}`);
            }
        }
        const lex = latestAnalysis.lexicalAnalysis;
        if (lex && typeof lex.lexicalSimilarity === "number") {
            lines.push(`TF-IDF lexical similarity (0-1, uncalibrated): ${lex.lexicalSimilarity.toFixed(4)}`);
        }
    }

    if (latestRoadmap && Array.isArray(latestRoadmap.items) && latestRoadmap.items.length > 0) {
        const counts = { not_started: 0, learning: 0, completed: 0 };
        for (const item of latestRoadmap.items) {
            counts[item.status] = (counts[item.status] || 0) + 1;
        }
        const topics = latestRoadmap.items
            .slice(0, 8)
            .map((i) => `${i.skill} (${i.priority}, ${i.status})`)
            .join("; ");
        lines.push(`Roadmap (${latestRoadmap.targetRoleTitle}): ${counts.completed} done, ${counts.learning} learning, ${counts.not_started} pending. Topics: ${topics}`);
    }

    const joined = lines.join("\n");
    return joined.length > MAX_CAREER_CONTEXT_CHARS
        ? `${joined.slice(0, MAX_CAREER_CONTEXT_CHARS).trimEnd()}...`
        : joined;
}

function buildAutoTitle(content, mode) {
    const cleaned = String(content || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return mode === "study" ? "Study Session" : "Career Chat";
    return cleaned.length > 60 ? `${cleaned.slice(0, 57)}...` : cleaned;
}

async function resolveSystemInstruction(actor, mode) {
    if (mode === "study") {
        // Study Mode works completely independently without reading any resume
        return buildStudySystemInstruction();
    }
    const context = await buildCareerContext(actor._id);
    return buildCareerSystemInstruction(context);
}

async function createConversation(actor, { mode = "career", title } = {}) {
    const conversation = await ChatConversation.create({
        userId: actor._id,
        mode,
        title: title ? title.trim().slice(0, 120) : mode === "study" ? "Study Session" : "New Career Chat",
        messages: [],
        messageCount: 0,
        lastMessageAt: new Date()
    });
    return conversation;
}

async function listConversations(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 50 });
    const filter = { userId: actor._id };
    if (query.mode) {
        filter.mode = query.mode;
    }

    const [items, total] = await Promise.all([
        ChatConversation.find(filter)
            .select("-messages")
            .sort({ lastMessageAt: -1 })
            .skip(skip)
            .limit(limit),
        ChatConversation.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getOwnedConversation(actor, conversationId) {
    const conversation = await ChatConversation.findById(conversationId);
    if (!conversation || String(conversation.userId) !== String(actor._id)) {
        throw AppError.notFound("Conversation not found", "CONVERSATION_NOT_FOUND");
    }
    return conversation;
}

async function sendMessage(actor, conversationId, content, options = {}) {
    const conversation = await getOwnedConversation(actor, conversationId);

    if ((conversation.messages || []).length + 2 > MAX_MESSAGES_PER_CONVERSATION) {
        throw AppError.badRequest(
            "This conversation has reached the maximum message limit. Please start a new conversation.",
            undefined,
            "CONVERSATION_FULL"
        );
    }

    const trimmed = String(content || "").trim();
    const systemInstruction = await resolveSystemInstruction(actor, conversation.mode);

    const historySlice = [...conversation.messages.slice(-(MAX_CONTEXT_MESSAGES - 1)), {
        role: "user",
        content: trimmed
    }];

    // Call LLM BEFORE persisting so failed provider calls never leave broken half-turns
    const reply = await llmProvider.generateReply({
        systemInstruction,
        messages: historySlice,
        signal: options.signal,
        meta: {
            feature: conversation.mode === "study" ? "ai_companion_study" : "ai_companion_career",
            operation: "chat_reply",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null
        }
    });

    const now = new Date();
    conversation.messages.push({ role: "user", content: trimmed, createdAt: now });
    conversation.messages.push({ role: "assistant", content: reply.text, createdAt: new Date() });
    conversation.messageCount = conversation.messages.length;
    conversation.lastMessageAt = new Date();

    if (
        conversation.messages.length === 2 &&
        (conversation.title === "New Career Chat" ||
            conversation.title === "Study Session" ||
            conversation.title === "New Conversation")
    ) {
        conversation.title = buildAutoTitle(trimmed, conversation.mode);
    }

    await conversation.save();

    return {
        conversation,
        assistantMessage: conversation.messages[conversation.messages.length - 1],
        provider: reply.provider,
        model: reply.model
    };
}

async function regenerateLastResponse(actor, conversationId, options = {}) {
    const conversation = await getOwnedConversation(actor, conversationId);
    const msgs = conversation.messages || [];

    if (msgs.length === 0) {
        throw AppError.badRequest(
            "Cannot regenerate a response in an empty conversation.",
            undefined,
            "EMPTY_CONVERSATION"
        );
    }

    // Remove trailing assistant turn(s) to find the last user prompt
    let endIdx = msgs.length;
    while (endIdx > 0 && msgs[endIdx - 1].role === "assistant") {
        endIdx -= 1;
    }

    if (endIdx === 0) {
        throw AppError.badRequest(
            "No user message found to regenerate from.",
            undefined,
            "NO_USER_MESSAGE"
        );
    }

    const baseHistory = msgs.slice(0, endIdx);
    const contextSlice = baseHistory.slice(-MAX_CONTEXT_MESSAGES).map((m) => ({
        role: m.role,
        content: m.content
    }));

    const systemInstruction = await resolveSystemInstruction(actor, conversation.mode);
    const reply = await llmProvider.generateReply({
        systemInstruction,
        messages: contextSlice,
        signal: options.signal,
        meta: {
            feature: conversation.mode === "study" ? "ai_companion_study" : "ai_companion_career",
            operation: "chat_regenerate",
            userId: actor?._id || null,
            organizationId: actor?.organizationId || null
        }
    });

    // Replace trailing assistant message(s) only after LLM succeeds
    conversation.messages = baseHistory;
    conversation.messages.push({ role: "assistant", content: reply.text, createdAt: new Date() });
    conversation.messageCount = conversation.messages.length;
    conversation.lastMessageAt = new Date();

    await conversation.save();

    return {
        conversation,
        assistantMessage: conversation.messages[conversation.messages.length - 1],
        provider: reply.provider,
        model: reply.model
    };
}

async function deleteConversation(actor, conversationId) {
    const conversation = await getOwnedConversation(actor, conversationId);
    await ChatConversation.deleteOne({ _id: conversation._id });
    return { deleted: true, id: conversation._id };
}

module.exports = {
    buildCareerContext,
    createConversation,
    listConversations,
    getOwnedConversation,
    sendMessage,
    regenerateLastResponse,
    deleteConversation
};
