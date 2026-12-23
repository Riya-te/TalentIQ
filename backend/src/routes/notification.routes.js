const express = require("express");
const notificationController = require("../controllers/notification.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    notificationIdParamSchema,
    listNotificationsQuerySchema
} = require("../validators/notification.validator");

const router = express.Router();

// Candidate-only persistent notification endpoints
router.use(authenticate, authorize("candidate"));

router.get(
    "/",
    validate({ query: listNotificationsQuerySchema }),
    notificationController.listMyNotifications
);

// Declare /read-all BEFORE /:notificationId/read
router.patch("/read-all", notificationController.markAllRead);

router.patch(
    "/:notificationId/read",
    validate({ params: notificationIdParamSchema }),
    notificationController.markNotificationRead
);

module.exports = router;
