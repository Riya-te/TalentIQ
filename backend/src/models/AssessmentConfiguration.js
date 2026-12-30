const mongoose = require("mongoose");
const { DEFAULT_DISCOUNT_TIERS } = require("../config/assessmentCatalog");

const discountTierSchema = new mongoose.Schema(
    {
        minPercentage: { type: Number, required: true, min: 0, max: 100 },
        maxPercentage: { type: Number, required: true, min: 0, max: 100 },
        discountPercentage: { type: Number, required: true, min: 0, max: 50 }
    },
    { _id: false }
);

/**
 * Authoritative singleton configuration for AI Skill Assessments and
 * merit-based Premium subscription discounts. Edited exclusively by Super Admin.
 */
const assessmentConfigurationSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            default: "default"
        },
        enabled: {
            type: Boolean,
            default: true
        },
        defaultPassingPercentage: {
            type: Number,
            min: 0,
            max: 100,
            default: 70
        },
        discountTiers: {
            type: [discountTierSchema],
            default: () => DEFAULT_DISCOUNT_TIERS.map((t) => ({ ...t }))
        },
        couponExpiryDays: {
            type: Number,
            min: 1,
            max: 180,
            default: 30
        },
        retakeCooldownHours: {
            type: Number,
            min: 0,
            max: 720,
            default: 24
        },
        maxAttemptsPerMonth: {
            type: Number,
            min: 1,
            max: 30,
            default: 3
        },
        maxActiveCouponsPerCandidate: {
            type: Number,
            min: 1,
            max: 5,
            default: 1
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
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

const AssessmentConfiguration = mongoose.model("AssessmentConfiguration", assessmentConfigurationSchema);

module.exports = { AssessmentConfiguration };
