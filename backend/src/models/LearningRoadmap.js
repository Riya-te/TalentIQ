const mongoose = require("mongoose");

const ROADMAP_STATUSES = ["not_started", "learning", "completed"];
const ROADMAP_PRIORITIES = ["high", "medium", "low"];

const videoRecommendationSchema = new mongoose.Schema(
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

const roadmapItemSchema = new mongoose.Schema(
    {
        skill: { type: String, required: true, trim: true, maxlength: 100 },
        normalizedSkill: { type: String, required: true, trim: true, lowercase: true },
        category: { type: String, enum: ["required", "preferred"], required: true },
        learningObjective: { type: String, required: true, trim: true, maxlength: 400 },
        priority: { type: String, enum: ROADMAP_PRIORITIES, required: true },
        status: { type: String, enum: ROADMAP_STATUSES, default: "not_started" },
        notes: { type: String, trim: true, maxlength: 500, default: "" },
        recommendedVideos: { type: [videoRecommendationSchema], default: [] },
        fallbackSearchUrl: { type: String, trim: true, default: "" },
        videoSource: {
            type: String,
            enum: ["youtube_api", "youtube_cache", "search_link_fallback"],
            default: "search_link_fallback"
        },
        videoStatusReason: { type: String, trim: true, default: "" },
        updatedAt: { type: Date, default: Date.now }
    },
    { _id: true }
);

const learningRoadmapSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        analysisId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ResumeAnalysis",
            required: true
        },
        targetRoleTitle: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160
        },
        items: {
            type: [roadmapItemSchema],
            default: []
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

learningRoadmapSchema.index({ userId: 1, createdAt: -1 });
learningRoadmapSchema.index({ userId: 1, analysisId: 1 });

const LearningRoadmap = mongoose.model("LearningRoadmap", learningRoadmapSchema);

module.exports = {
    LearningRoadmap,
    ROADMAP_STATUSES,
    ROADMAP_PRIORITIES
};
