const mongoose = require("mongoose");

const STORAGE_PROVIDERS = ["local", "vercel_blob", "s3"];
const ALLOWED_RESUME_MIME_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];

const resumeSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        storageProvider: {
            type: String,
            enum: STORAGE_PROVIDERS,
            required: true,
            default: "local"
        },
        storageKey: {
            type: String,
            required: true,
            unique: true,
            select: false
        },
        originalFilename: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },
        mimeType: {
            type: String,
            enum: ALLOWED_RESUME_MIME_TYPES,
            required: true
        },
        fileSize: {
            type: Number,
            required: true,
            min: 1
        },
        checksumSha256: {
            type: String,
            required: true,
            select: false
        },
        isCurrent: {
            type: Boolean,
            default: true
        },
        uploadedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.storageKey;
                delete ret.checksumSha256;
                delete ret.__v;
                return ret;
            }
        },
        toObject: {
            transform(_doc, ret) {
                delete ret.storageKey;
                delete ret.checksumSha256;
                delete ret.__v;
                return ret;
            }
        }
    }
);

resumeSchema.index({ userId: 1, isCurrent: 1, uploadedAt: -1 });

const Resume = mongoose.model("Resume", resumeSchema);

module.exports = {
    Resume,
    STORAGE_PROVIDERS,
    ALLOWED_RESUME_MIME_TYPES
};
