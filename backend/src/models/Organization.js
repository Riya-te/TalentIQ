const mongoose = require("mongoose");

const ORGANIZATION_STATUSES = ["active", "suspended", "inactive"];
const ORGANIZATION_VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"];

const DEFAULT_ORG_POLICIES = {
    allowGlobalQuestionLibrary: true,
    requireOrgAdminPublishApproval: false,
    defaultPassingPercentage: 70
};

const organizationPoliciesSchema = new mongoose.Schema(
    {
        allowGlobalQuestionLibrary: { type: Boolean, default: true },
        requireOrgAdminPublishApproval: { type: Boolean, default: false },
        defaultPassingPercentage: { type: Number, min: 0, max: 100, default: 70 }
    },
    { _id: false }
);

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
        },
        policies: {
            type: organizationPoliciesSchema,
            default: () => ({ ...DEFAULT_ORG_POLICIES })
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
    ORGANIZATION_VERIFICATION_STATUSES,
    DEFAULT_ORG_POLICIES
};
