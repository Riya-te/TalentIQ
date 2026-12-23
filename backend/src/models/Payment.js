const mongoose = require("mongoose");

const PAYMENT_STATUSES = ["created", "verified", "captured", "failed"];
const ACTIVE_PREMIUM_STATUSES = ["verified", "captured"];

const paymentSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        planId: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        amount: {
            type: Number,
            required: true,
            min: 100 // smallest unit (paise)
        },
        currency: {
            type: String,
            required: true,
            uppercase: true,
            trim: true,
            default: "INR"
        },
        razorpayOrderId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        razorpayPaymentId: {
            type: String,
            trim: true,
            default: undefined
        },
        razorpaySignature: {
            type: String,
            trim: true,
            select: false,
            default: undefined
        },
        status: {
            type: String,
            enum: PAYMENT_STATUSES,
            required: true,
            default: "created"
        },
        verifiedAt: {
            type: Date,
            default: null
        },
        subscriptionExpiresAt: {
            type: Date,
            default: null
        },
        failureReason: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        // Track processed Razorpay webhook event IDs for strict idempotency
        processedWebhookEventIds: {
            type: [String],
            default: [],
            select: false
        },
        lastWebhookEvent: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        lastWebhookAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.razorpaySignature;
                delete ret.processedWebhookEventIds;
                delete ret.__v;
                return ret;
            }
        },
        toObject: {
            transform(_doc, ret) {
                delete ret.razorpaySignature;
                delete ret.processedWebhookEventIds;
                delete ret.__v;
                return ret;
            }
        }
    }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, status: 1, subscriptionExpiresAt: -1 });
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });

const Payment = mongoose.model("Payment", paymentSchema);

module.exports = {
    Payment,
    PAYMENT_STATUSES,
    ACTIVE_PREMIUM_STATUSES
};
