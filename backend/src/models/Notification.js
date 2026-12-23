const mongoose = require("mongoose");

const NOTIFICATION_TYPES = [
    "application_status_changed",
    "application_submitted",
    "system"
];

const notificationSchema = new mongoose.Schema(
    {
        recipientId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 140
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 600
        },
        type: {
            type: String,
            enum: NOTIFICATION_TYPES,
            required: true,
            default: "application_status_changed"
        },
        relatedApplicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Application",
            default: null
        },
        // Deterministic idempotency key preventing duplicate notifications from repeated requests
        eventKey: {
            type: String,
            trim: true,
            maxlength: 220,
            default: undefined
        },
        isRead: {
            type: Boolean,
            default: false
        },
        readAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                delete ret.eventKey;
                return ret;
            }
        },
        toObject: {
            transform(_doc, ret) {
                delete ret.__v;
                delete ret.eventKey;
                return ret;
            }
        }
    }
);

notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, isRead: 1 });
notificationSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = {
    Notification,
    NOTIFICATION_TYPES
};
