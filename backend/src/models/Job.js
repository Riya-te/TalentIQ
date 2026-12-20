const mongoose = require("mongoose");

const JOB_STATUSES = ["draft", "published", "closed", "archived"];
const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "internship", "temporary"];
const WORKPLACE_TYPES = ["onsite", "remote", "hybrid"];
const EXPERIENCE_LEVELS = ["entry", "mid", "senior", "lead", "executive"];

const salaryRangeSchema = new mongoose.Schema(
    {
        minimum: { type: Number, min: 0, default: null },
        maximum: { type: Number, min: 0, default: null },
        currency: { type: String, trim: true, uppercase: true, maxlength: 10, default: "USD" }
    },
    { _id: false }
);

const jobSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 140
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        description: {
            type: String,
            required: true,
            trim: true,
            minlength: 20,
            maxlength: 10000
        },
        responsibilities: {
            type: [String],
            default: []
        },
        requirements: {
            type: [String],
            default: []
        },
        requiredSkills: {
            type: [String],
            default: []
        },
        preferredSkills: {
            type: [String],
            default: []
        },
        experienceLevel: {
            type: String,
            enum: EXPERIENCE_LEVELS,
            required: true
        },
        minimumExperience: {
            type: Number,
            min: 0,
            max: 50,
            default: 0
        },
        maximumExperience: {
            type: Number,
            min: 0,
            max: 50,
            default: null
        },
        employmentType: {
            type: String,
            enum: EMPLOYMENT_TYPES,
            required: true
        },
        workplaceType: {
            type: String,
            enum: WORKPLACE_TYPES,
            required: true
        },
        location: {
            type: String,
            required: true,
            trim: true,
            maxlength: 140
        },
        salaryRange: {
            type: salaryRangeSchema,
            default: () => ({})
        },
        openings: {
            type: Number,
            min: 1,
            max: 1000,
            default: 1
        },
        department: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        status: {
            type: String,
            enum: JOB_STATUSES,
            default: "draft"
        },
        applicationDeadline: {
            type: Date,
            default: null
        },
        publishedAt: {
            type: Date,
            default: null
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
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

jobSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ status: 1, requiredSkills: 1 });
jobSchema.index({ status: 1, location: 1, employmentType: 1, experienceLevel: 1 });
jobSchema.index({ title: "text", description: "text", requiredSkills: "text", preferredSkills: "text" });

const Job = mongoose.model("Job", jobSchema);

module.exports = {
    Job,
    JOB_STATUSES,
    EMPLOYMENT_TYPES,
    WORKPLACE_TYPES,
    EXPERIENCE_LEVELS
};
