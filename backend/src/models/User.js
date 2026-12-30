const mongoose = require("mongoose");

const USER_ROLES = ["super_admin", "admin", "recruiter", "candidate"];
const USER_STATUSES = ["active", "suspended", "inactive"];

const DEFAULT_RECRUITER_PERMISSIONS = {
    canManageJobs: true,
    canCreateQuestions: true,
    canBrowseGlobalLibrary: true,
    canAssignAssessments: true,
    canViewAssessmentResults: true,
    canManageOrgAssessments: false
};

const recruiterPermissionsSchema = new mongoose.Schema(
    {
        canManageJobs: { type: Boolean, default: true },
        canCreateQuestions: { type: Boolean, default: true },
        canBrowseGlobalLibrary: { type: Boolean, default: true },
        canAssignAssessments: { type: Boolean, default: true },
        canViewAssessmentResults: { type: Boolean, default: true },
        canManageOrgAssessments: { type: Boolean, default: false }
    },
    { _id: false }
);

const profileSchema = new mongoose.Schema(
    {
        phone: { type: String, trim: true, maxlength: 30, default: "" },
        location: { type: String, trim: true, maxlength: 120, default: "" },
        headline: { type: String, trim: true, maxlength: 160, default: "" },
        bio: { type: String, trim: true, maxlength: 1000, default: "" },
        linkedinUrl: { type: String, trim: true, maxlength: 300, default: "" },
        avatarUrl: { type: String, trim: true, maxlength: 500, default: "" }
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        passwordHash: {
            type: String,
            required: true,
            select: false
        },
        role: {
            type: String,
            enum: USER_ROLES,
            required: true,
            immutable: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null,
            required() {
                return this.role === "admin" || this.role === "recruiter";
            }
        },
        status: {
            type: String,
            enum: USER_STATUSES,
            default: "active"
        },
        profile: {
            type: profileSchema,
            default: () => ({})
        },
        tokenVersion: {
            type: Number,
            default: 0,
            min: 0
        },
        lastLoginAt: {
            type: Date,
            default: null
        },
        permissions: {
            type: recruiterPermissionsSchema,
            default: () => ({ ...DEFAULT_RECRUITER_PERMISSIONS })
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.passwordHash;
                delete ret.tokenVersion;
                delete ret.__v;
                return ret;
            }
        },
        toObject: {
            transform(_doc, ret) {
                delete ret.passwordHash;
                delete ret.tokenVersion;
                delete ret.__v;
                return ret;
            }
        }
    }
);

userSchema.index({ organizationId: 1, role: 1 });
userSchema.index({ status: 1 });

const User = mongoose.model("User", userSchema);

module.exports = {
    User,
    USER_ROLES,
    USER_STATUSES,
    DEFAULT_RECRUITER_PERMISSIONS
};
