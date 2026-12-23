const notificationService = require("../services/notification.service");
const { sendSuccess } = require("../utils/apiResponse");

async function listMyNotifications(req, res) {
    const result = await notificationService.listMyNotifications(
        req.user,
        req.validatedQuery || req.query
    );
    const totalPages = result.limit > 0 ? Math.ceil(result.total / result.limit) : 0;

    return sendSuccess(res, {
        statusCode: 200,
        data: {
            items: result.items,
            unreadCount: result.unreadCount
        },
        meta: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages,
            hasNextPage: result.page < totalPages,
            hasPrevPage: result.page > 1
        }
    });
}

async function markNotificationRead(req, res) {
    const data = await notificationService.markNotificationRead(
        req.user,
        req.params.notificationId
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Notification marked as read",
        data
    });
}

async function markAllRead(req, res) {
    const data = await notificationService.markAllRead(req.user);
    return sendSuccess(res, {
        statusCode: 200,
        message: "All notifications marked as read",
        data
    });
}

module.exports = {
    listMyNotifications,
    markNotificationRead,
    markAllRead
};
