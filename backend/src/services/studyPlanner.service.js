const { StudyPlanner } = require("../models/StudyPlanner");
const AppError = require("../utils/AppError");

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function endOfTodayUtc() {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
}

function computeStatsFromRecords(records = []) {
    const todayEnd = endOfTodayUtc().getTime();
    let notStarted = 0;
    let revising = 0;
    let completed = 0;
    let dueForRevision = 0;

    for (const record of records) {
        if (record.status === "completed") {
            completed += 1;
        } else if (record.status === "revising") {
            revising += 1;
        } else {
            notStarted += 1;
        }

        if (record.status !== "completed" && record.revisionDate) {
            const revMs = new Date(record.revisionDate).getTime();
            if (Number.isFinite(revMs) && revMs <= todayEnd) {
                dueForRevision += 1;
            }
        }
    }

    const total = records.length;
    const completionPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
        total,
        notStarted,
        revising,
        completed,
        completionPercentage,
        dueForRevision
    };
}

async function computeUserStats(userId) {
    const allUserTopics = await StudyPlanner.find({ userId })
        .select("status revisionDate")
        .lean();
    return computeStatsFromRecords(allUserTopics);
}

async function listTopics(user, query = {}) {
    const userId = user._id;
    const filter = { userId };

    if (query.status) {
        filter.status = query.status;
    }

    if (query.subject) {
        filter.subject = { $regex: `^${escapeRegex(query.subject)}$`, $options: "i" };
    }

    const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 200);

    const [items, stats] = await Promise.all([
        StudyPlanner.find(filter).sort({ createdAt: -1 }).limit(limit),
        computeUserStats(userId)
    ]);

    return {
        items: items.map((doc) => (typeof doc.toJSON === "function" ? doc.toJSON() : doc)),
        stats
    };
}

async function createTopic(user, payload) {
    const userId = user._id;
    const now = new Date();
    const status = payload.status || "not_started";

    const doc = await StudyPlanner.create({
        userId,
        subject: payload.subject,
        topic: payload.topic,
        status,
        revisionDate: payload.revisionDate ?? null,
        notes: payload.notes ?? "",
        lastRevisedAt: status === "revising" || status === "completed" ? now : null,
        completedAt: status === "completed" ? now : null
    });

    const stats = await computeUserStats(userId);
    return {
        item: typeof doc.toJSON === "function" ? doc.toJSON() : doc,
        stats
    };
}

async function updateTopic(user, topicId, payload) {
    const userId = user._id;
    const doc = await StudyPlanner.findOne({ _id: topicId, userId });

    if (!doc) {
        throw AppError.notFound("Study topic not found", "STUDY_TOPIC_NOT_FOUND");
    }

    if (payload.subject !== undefined) doc.subject = payload.subject;
    if (payload.topic !== undefined) doc.topic = payload.topic;
    if (payload.revisionDate !== undefined) doc.revisionDate = payload.revisionDate;
    if (payload.notes !== undefined) doc.notes = payload.notes;

    if (payload.status !== undefined) {
        const previousStatus = doc.status;
        doc.status = payload.status;
        const now = new Date();

        if (payload.status === "completed") {
            if (previousStatus !== "completed" || !doc.completedAt) {
                doc.completedAt = now;
            }
            doc.lastRevisedAt = now;
        } else if (payload.status === "revising") {
            doc.completedAt = null;
            doc.lastRevisedAt = now;
        } else {
            doc.completedAt = null;
        }
    }

    await doc.save();

    const stats = await computeUserStats(userId);
    return {
        item: typeof doc.toJSON === "function" ? doc.toJSON() : doc,
        stats
    };
}

async function deleteTopic(user, topicId) {
    const userId = user._id;
    const deleted = await StudyPlanner.findOneAndDelete({ _id: topicId, userId });

    if (!deleted) {
        throw AppError.notFound("Study topic not found", "STUDY_TOPIC_NOT_FOUND");
    }

    const stats = await computeUserStats(userId);
    return {
        deletedId: String(topicId),
        stats
    };
}

module.exports = {
    listTopics,
    createTopic,
    updateTopic,
    deleteTopic,
    computeStatsFromRecords
};
