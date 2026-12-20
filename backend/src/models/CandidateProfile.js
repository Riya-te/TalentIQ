const mongoose = require("mongoose");

const educationSchema = new mongoose.Schema(
    {
        institution: { type: String, required: true, trim: true, maxlength: 160 },
        degree: { type: String, required: true, trim: true, maxlength: 120 },
        fieldOfStudy: { type: String, trim: true, maxlength: 120, default: "" },
        startDate: { type: Date, default: null },
        endDate: { type: Date, default: null },
        grade: { type: String, trim: true, maxlength: 40, default: "" }
    },
    { _id: false }
);

const workExperienceSchema = new mongoose.Schema(
    {
        company: { type: String, required: true, trim: true, maxlength: 160 },
        title: { type: String, required: true, trim: true, maxlength: 140 },
        location: { type: String, trim: true, maxlength: 140, default: "" },
        startDate: { type: Date, default: null },
        endDate: { type: Date, default: null },
        isCurrent: { type: Boolean, default: false },
        description: { type: String, trim: true, maxlength: 2000, default: "" }
    },
    { _id: false }
);

const projectSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 140 },
        description: { type: String, trim: true, maxlength: 1500, default: "" },
        technologies: { type: [String], default: [] },
        url: { type: String, trim: true, maxlength: 300, default: "" }
    },
    { _id: false }
);

const certificationSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 160 },
        issuer: { type: String, trim: true, maxlength: 140, default: "" },
        issuedAt: { type: Date, default: null },
        credentialUrl: { type: String, trim: true, maxlength: 300, default: "" }
    },
    { _id: false }
);

const candidateProfileSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            immutable: true
        },
        fullName: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        phone: {
            type: String,
            trim: true,
            maxlength: 30,
            default: ""
        },
        headline: {
            type: String,
            trim: true,
            maxlength: 160,
            default: ""
        },
        professionalSummary: {
            type: String,
            trim: true,
            maxlength: 3000,
            default: ""
        },
        location: {
            type: String,
            trim: true,
            maxlength: 140,
            default: ""
        },
        skills: {
            type: [String],
            default: []
        },
        education: {
            type: [educationSchema],
            default: []
        },
        workExperience: {
            type: [workExperienceSchema],
            default: []
        },
        projects: {
            type: [projectSchema],
            default: []
        },
        certifications: {
            type: [certificationSchema],
            default: []
        },
        portfolioUrl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        linkedInUrl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        githubUrl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        resumeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Resume",
            default: null
        },
        profileCompletionPercentage: {
            type: Number,
            min: 0,
            max: 100,
            default: 0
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

candidateProfileSchema.index({ skills: 1 });
candidateProfileSchema.index({ location: 1 });

function calculateProfileCompletion(profile) {
    const checks = [
        Boolean(profile.fullName && profile.fullName.trim()),
        Boolean(profile.phone && profile.phone.trim()),
        Boolean(profile.headline && profile.headline.trim()),
        Boolean(profile.professionalSummary && profile.professionalSummary.trim()),
        Boolean(profile.location && profile.location.trim()),
        Array.isArray(profile.skills) && profile.skills.length > 0,
        Array.isArray(profile.education) && profile.education.length > 0,
        Array.isArray(profile.workExperience) && profile.workExperience.length > 0,
        Array.isArray(profile.projects) && profile.projects.length > 0,
        Boolean(profile.resumeId)
    ];

    const completed = checks.filter(Boolean).length;
    return Math.round((completed / checks.length) * 100);
}

const CandidateProfile = mongoose.model("CandidateProfile", candidateProfileSchema);

module.exports = {
    CandidateProfile,
    calculateProfileCompletion
};
