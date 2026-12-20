const mongoose = require("mongoose");

const cachedVideoSchema = new mongoose.Schema(
    {
        videoId: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        channelTitle: { type: String, trim: true, default: "" },
        thumbnailUrl: { type: String, trim: true, default: "" },
        watchUrl: { type: String, required: true, trim: true },
        description: { type: String, trim: true, default: "" },
        publishedAt: { type: String, trim: true, default: "" },
        level: { type: String, enum: ["beginner", "intermediate", "all"], default: "beginner" }
    },
    { _id: false }
);

const youtubeCacheSchema = new mongoose.Schema(
    {
        cacheKey: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        topic: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        level: {
            type: String,
            enum: ["beginner", "intermediate", "all"],
            default: "beginner"
        },
        videos: {
            type: [cachedVideoSchema],
            default: []
        },
        fetchedAt: {
            type: Date,
            default: Date.now
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: false,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        }
    }
);

youtubeCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const YoutubeCache = mongoose.model("YoutubeCache", youtubeCacheSchema);

module.exports = {
    YoutubeCache
};
