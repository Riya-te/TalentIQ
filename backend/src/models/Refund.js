const mongoose = require("mongoose");

const REFUND_STATUSES = ["recorded", "processed", "failed"];

const refundSchema = new mongoose.Schema(
    {
        paymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Payment",
            required: true,
            index: true
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        amountPaise: {
            type: Number,
            required: true,
            min: 100
        },
        currency: {
            type: String,
            uppercase: true,
            trim: true,
            default: "INR"
        },
        reason: {
            type: String,
            required: true,
            trim: true,
            maxlength: 400
        },
        status: {
            type: String,
            enum: REFUND_STATUSES,
            default: "recorded"
        },
        isTestMode: {
            type: Boolean,
            default: true
        },
        razorpayRefundId: {
            type: String,
            trim: true,
            default: null
        },
        initiatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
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

refundSchema.index({ createdAt: -1 });

const Refund = mongoose.model("Refund", refundSchema);

module.exports = {
    Refund,
    REFUND_STATUSES
};
