const { Notification } = require("../models/Notification");
const { parsePagination } = require("../utils/pagination");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

const STATUS_DISPLAY_LABELS = {
    submitted: "Applied",
    under_review: "Under Review",
    shortlisted: "Shortlisted",
    interview: "Interview",
    hired: "Selected",
    rejected: "Rejected",
    withdrawn: "Withdrawn"
};

function getFriendlyStatusLabel(status) {
    return STATUS_DISPLAY_LABELS[status] || status || "Updated";
}

/**
 * Safely creates a persistent candidate notification for an application status transition.
 * Uses a deterministic eventKey so duplicate/retried requests never create duplicate records.
 * Never embeds private recruiterNotes.
 */
async function createApplicationStatusNotification({
    recipientId,
    organizationId = null,
    applicationId,
    jobTitle = "your job application",
    organizationName = "",
    previousStatus = null,
    newStatus,
    historyCount = 0
}) {
    if (!recipientId || !applicationId || !newStatus) return null;
    if (previousStatus && previousStatus === newStatus) return null;

    const statusLabel = getFriendlyStatusLabel(newStatus);
    const companySegment = organizationName ? ` at ${organizationName}` : "";
    const title = `Application ${statusLabel}`;
    const message = `Your application for ${jobTitle}${companySegment} has been updated to ${statusLabel}.`;
    const eventKey = `app:${String(applicationId)}:status:${previousStatus || "none"}->${newStatus}:${historyCount}`;

    try {
        const created = await Notification.create({
            recipientId,
            organizationId: organizationId || null,
            title: title.slice(0, 140),
            message: message.slice(0, 600),
            type: "application_status_changed",
            relatedApplicationId: applicationId,
            eventKey,
            isRead: false,
            readAt: null
        });
        return typeof created.toJSON === "function" ? created.toJSON() : created;
    } catch (err) {
        // Ignore duplicate eventKey inserts so repeated calls stay idempotent
        if (err && err.code === 11000) {
            logger.info("Skipped duplicate application status notification", {
                applicationId: String(applicationId),
                newStatus
            });
            return null;
        }
        throw err;
    }
}

async function listMyNotifications(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 50 });
    const recipientId = actor._id;
    const filter = { recipientId };
    if (query.unreadOnly) {
        filter.isRead = false;
    }

    const [items, total, unreadCount] = await Promise.all([
        Notification.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        Notification.countDocuments(filter),
        Notification.countDocuments({ recipientId, isRead: false })
    ]);

    return {
        items: items.map((doc) => (typeof doc.toJSON === "function" ? doc.toJSON() : doc)),
        unreadCount,
        page,
        limit,
        total
    };
}

async function markNotificationRead(actor, notificationId) {
    const doc = await Notification.findOne({
        _id: notificationId,
        recipientId: actor._id
    });

    if (!doc) {
        throw AppError.notFound("Notification not found", "NOTIFICATION_NOT_FOUND");
    }

    if (!doc.isRead) {
        doc.isRead = true;
        doc.readAt = new Date();
        await doc.save();
    }

    const unreadCount = await Notification.countDocuments({
        recipientId: actor._id,
        isRead: false
    });

    return {
        notification: typeof doc.toJSON === "function" ? doc.toJSON() : doc,
        unreadCount
    };
}

async function markAllRead(actor) {
    const now = new Date();
    const result = await Notification.updateMany(
        { recipientId: actor._id, isRead: false },
        { $set: { isRead: true, readAt: now } }
    );

    return {
        updatedCount: result?.modifiedCount ?? 0,
        unreadCount: 0
    };
}

module.exports = {
    STATUS_DISPLAY_LABELS,
    getFriendlyStatusLabel,
    createApplicationStatusNotification,
    listMyNotifications,
    markNotificationRead,
    markAllRead
};
