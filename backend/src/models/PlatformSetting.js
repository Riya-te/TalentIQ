const mongoose = require("mongoose");

/**
 * Non-secret platform-wide operational settings persisted in MongoDB.
 * Never store API keys, JWT secrets, Razorpay credentials, or database URIs here.
 */
const platformSettingSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            default: "default"
        },
        platformName: {
            type: String,
            trim: true,
            minlength: 2,
            maxlength: 80,
            default: "TalentIQ"
        },
        supportEmail: {
            type: String,
            trim: true,
            lowercase: true,
            maxlength: 120,
            default: ""
        },
        maintenanceBannerEnabled: {
            type: Boolean,
            default: false
        },
        maintenanceBannerMessage: {
            type: String,
            trim: true,
            maxlength: 240,
            default: ""
        },
        auditRetentionDays: {
            type: Number,
            min: 30,
            max: 3650,
            default: 365
        },
        usageRetentionDays: {
            type: Number,
            min: 7,
            max: 1825,
            default: 180
        },
        notifications: {
            onOrganizationRegistration: { type: Boolean, default: true },
            onPaymentFailure: { type: Boolean, default: true },
            onSecurityEvents: { type: Boolean, default: true }
        },
        // Saved defaults only — enforced once Phase 2 Assessment Engine launches.
        assessmentDefaults: {
            enabled: { type: Boolean, default: false },
            passingScorePercent: { type: Number, min: 0, max: 100, default: 70 },
            discountPercentOnPass: { type: Number, min: 0, max: 50, default: 0 },
            maxAttemptsPerMonth: { type: Number, min: 1, max: 20, default: 3 }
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

const PlatformSetting = mongoose.model("PlatformSetting", platformSettingSchema);

module.exports = { PlatformSetting };
