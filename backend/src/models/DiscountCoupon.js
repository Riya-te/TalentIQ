const mongoose = require("mongoose");

const COUPON_STATUSES = ["active", "reserved", "redeemed", "expired"];

const discountCouponSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true,
            minlength: 6,
            maxlength: 32
        },
        candidateId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true
        },
        assessmentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Assessment",
            required: true,
            immutable: true
        },
        // Unique index enforces strictly at most one merit coupon per assessment attempt
        assessmentAttemptId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AssessmentAttempt",
            required: true,
            unique: true,
            immutable: true
        },
        scorePercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100
        },
        planId: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            default: "premium_monthly"
        },
        originalAmountPaise: {
            type: Number,
            required: true,
            min: 100
        },
        discountPercentage: {
            type: Number,
            required: true,
            min: 1,
            max: 50
        },
        discountAmountPaise: {
            type: Number,
            required: true,
            min: 0
        },
        // Clamped to >= 100 paise (INR 1) for Razorpay compatibility
        discountedAmountPaise: {
            type: Number,
            required: true,
            min: 100
        },
        status: {
            type: String,
            enum: COUPON_STATUSES,
            default: "active",
            index: true
        },
        reservedOrderId: {
            type: String,
            trim: true,
            default: null
        },
        reservedAt: {
            type: Date,
            default: null
        },
        redeemedPaymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Payment",
            default: null
        },
        redeemedAt: {
            type: Date,
            default: null
        },
        expiresAt: {
            type: Date,
            required: true,
            index: true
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

discountCouponSchema.index({ candidateId: 1, status: 1, expiresAt: 1 });

const DiscountCoupon = mongoose.model("DiscountCoupon", discountCouponSchema);

module.exports = {
    DiscountCoupon,
    COUPON_STATUSES
};
