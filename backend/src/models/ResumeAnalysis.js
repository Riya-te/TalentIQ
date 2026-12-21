const mongoose = require("mongoose");

const experienceItemSchema = new mongoose.Schema(
    {
        title: { type: String, trim: true, default: "" },
        company: { type: String, trim: true, default: "" },
        period: { type: String, trim: true, default: "" },
        highlights: { type: [String], default: [] }
    },
    { _id: false }
);

const projectItemSchema = new mongoose.Schema(
    {
        name: { type: String, trim: true, default: "" },
        description: { type: String, trim: true, default: "" },
        technologies: { type: [String], default: [] }
    },
    { _id: false }
);

const educationItemSchema = new mongoose.Schema(
    {
        institution: { type: String, trim: true, default: "" },
        degree: { type: String, trim: true, default: "" },
        period: { type: String, trim: true, default: "" },
        details: { type: String, trim: true, default: "" }
    },
    { _id: false }
);

const matchedSkillSchema = new mongoose.Schema(
    {
        skill: { type: String, required: true, trim: true },
        type: { type: String, enum: ["required", "preferred"], required: true },
        evidenceStatus: { type: String, enum: ["found_in_resume"], default: "found_in_resume" },
        evidenceSource: {
            type: String,
            enum: ["parsed_resume", "candidate_profile", "both"],
            default: "parsed_resume"
        },
        explanation: { type: String, required: true }
    },
    { _id: false }
);

const missingSkillSchema = new mongoose.Schema(
    {
        skill: { type: String, required: true, trim: true },
        type: { type: String, enum: ["required", "preferred"], required: true },
        priority: { type: String, enum: ["high", "medium", "low"], required: true },
        evidenceStatus: { type: String, enum: ["not_found_in_resume"], default: "not_found_in_resume" },
        explanation: { type: String, required: true },
        learningObjective: { type: String, required: true }
    },
    { _id: false }
);

const learningPrioritySchema = new mongoose.Schema(
    {
        skill: { type: String, required: true, trim: true },
        priority: { type: String, enum: ["high", "medium", "low"], required: true },
        reason: { type: String, required: true }
    },
    { _id: false }
);

const resumeAnalysisSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        resumeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Resume",
            required: true
        },
        originalFilename: {
            type: String,
            trim: true,
            default: ""
        },
        analysisMode: {
            type: String,
            enum: ["parsed_only", "role_comparison"],
            default: "parsed_only"
        },
        processingStatus: {
            type: String,
            enum: ["completed", "partial", "ocr_required", "failed"],
            default: "completed"
        },
        parserSource: {
            type: String,
            enum: ["node_parser", "ocr_parser", "ml_service", "builtin_node"],
            default: "node_parser"
        },
        ocrAttempted: {
            type: Boolean,
            default: false
        },
        ocrAvailable: {
            type: Boolean,
            default: null
        },
        parserWarnings: {
            type: [String],
            default: []
        },
        extractedData: {
            wordCount: { type: Number, default: 0 },
            characterCount: { type: Number, default: 0 },
            skills: { type: [String], default: [] },
            experience: { type: [experienceItemSchema], default: [] },
            projects: { type: [projectItemSchema], default: [] },
            education: { type: [educationItemSchema], default: [] },
            certifications: { type: [String], default: [] },
            achievements: { type: [String], default: [] }
        },
        targetRole: {
            type: {
                type: String,
                enum: ["preset", "custom", "job_listing"],
                default: null
            },
            key: { type: String, trim: true, default: null },
            title: { type: String, trim: true, default: "" },
            jobId: { type: mongoose.Schema.Types.ObjectId, ref: "Job", default: null },
            requiredSkills: { type: [String], default: [] },
            preferredSkills: { type: [String], default: [] }
        },
        skillGapAnalysis: {
            matchScore: { type: Number, min: 0, max: 100, default: null },
            requiredCoverage: {
                matched: { type: Number, default: 0 },
                total: { type: Number, default: 0 },
                percentage: { type: Number, min: 0, max: 100, default: 0 }
            },
            preferredCoverage: {
                matched: { type: Number, default: 0 },
                total: { type: Number, default: 0 },
                percentage: { type: Number, min: 0, max: 100, default: 0 }
            },
            matchedSkills: { type: [matchedSkillSchema], default: [] },
            missingRequiredSkills: { type: [missingSkillSchema], default: [] },
            missingPreferredSkills: { type: [missingSkillSchema], default: [] },
            potentialKnowledgeGaps: { type: [String], default: [] },
            learningPriorities: { type: [learningPrioritySchema], default: [] },
            summaryNote: { type: String, default: "" }
        },
        lexicalAnalysis: {
            lexicalSimilarity: { type: Number, min: 0, max: 1, default: null },
            isCalibratedPercentage: { type: Boolean, default: false },
            topOverlappingTerms: { type: [String], default: [] },
            matcherSource: {
                type: String,
                enum: ["ml_service_tfidf", "rule_based_fallback"],
                default: "rule_based_fallback"
            },
            explanation: { type: String, default: "" }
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

resumeAnalysisSchema.index({ userId: 1, createdAt: -1 });
resumeAnalysisSchema.index({ userId: 1, resumeId: 1, createdAt: -1 });

const ResumeAnalysis = mongoose.model("ResumeAnalysis", resumeAnalysisSchema);

module.exports = {
    ResumeAnalysis
};
