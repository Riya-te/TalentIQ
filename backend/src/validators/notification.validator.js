const { z } = require("zod");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const notificationIdParamSchema = z.object({
    notificationId: z.string().trim().regex(objectIdRegex, "Invalid notification ID format")
});

const listNotificationsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    unreadOnly: z
        .enum(["true", "false"])
        .optional()
        .transform((val) => val === "true")
});

module.exports = {
    notificationIdParamSchema,
    listNotificationsQuerySchema
};
