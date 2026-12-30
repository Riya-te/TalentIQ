const mongoose = require("mongoose");

const ORGANIZATION_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"];

const organizationSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        companyEmail: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        website: {
            type: String,
            trim: true,
            default: ""
        },
        industry: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        status: {
            type: String,
            enum: ORGANIZATION_STATUSES,
            default: "active",
            index: true
        },
        verificationStatus: {
            type: String,
            enum: ORGANIZATION_VERIFICATION_STATUSES,
            default: "unverified",
            index: true
        },
        verifiedAt: {
            type: Date,
            default: null
        },
        verifiedBy: {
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

const Organization = mongoose.model("Organization", organizationSchema);

module.exports = {
    Organization,
    ORGANIZATION_STATUSES,
    ORGANIZATION_VERIFICATION_STATUSES
};
