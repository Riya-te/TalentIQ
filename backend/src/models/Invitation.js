const mongoose = require("mongoose");

const INVITATION_STATUSES = ["pending", "accepted", "revoked", "expired"];

const invitationSchema = new mongoose.Schema(
    {
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true
        },
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },
        role: {
            type: String,
            enum: ["recruiter"],
            default: "recruiter",
            immutable: true
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true,
            select: false
        },
        invitedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        status: {
            type: String,
            enum: INVITATION_STATUSES,
            default: "pending"
        },
        expiresAt: {
            type: Date,
            required: true
        },
        acceptedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.tokenHash;
                delete ret.__v;
                return ret;
            }
        }
    }
);

invitationSchema.index({ organizationId: 1, status: 1 });
invitationSchema.index({ email: 1, organizationId: 1, status: 1 });
invitationSchema.index({ expiresAt: 1 });

const Invitation = mongoose.model("Invitation", invitationSchema);

module.exports = {
    Invitation,
    INVITATION_STATUSES
};
