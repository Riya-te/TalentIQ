const { CandidateProfile, calculateProfileCompletion } = require("../models/CandidateProfile");
const { Application } = require("../models/Application");
const AppError = require("../utils/AppError");
const { requireOrganizationId } = require("../utils/tenant");

function normalizeSkills(skills) {
    if (!Array.isArray(skills)) return undefined;
    const seen = new Set();
    const cleaned = [];
    for (const raw of skills) {
        const trimmed = String(raw).trim();
        const key = trimmed.toLowerCase();
        if (trimmed && !seen.has(key)) {
            seen.add(key);
            cleaned.push(trimmed);
        }
    }
    return cleaned;
}

async function getMyProfile(actor) {
    let profile = await CandidateProfile.findOne({ userId: actor._id }).populate("resumeId");

    if (!profile) {
        profile = await CandidateProfile.create({
            userId: actor._id,
            fullName: actor.fullName || ""
        });
        profile.profileCompletionPercentage = calculateProfileCompletion(profile);
        await profile.save();
    }

    return profile;
}

async function updateMyProfile(actor, data) {
    let profile = await CandidateProfile.findOne({ userId: actor._id });

    if (!profile) {
        profile = new CandidateProfile({
            userId: actor._id,
            fullName: actor.fullName || ""
        });
    }

    const allowlisted = [
        "fullName",
        "phone",
        "headline",
        "professionalSummary",
        "location",
        "education",
        "workExperience",
        "projects",
        "certifications",
        "portfolioUrl",
        "linkedInUrl",
        "githubUrl"
    ];

    for (const field of allowlisted) {
        if (data[field] !== undefined) {
            profile[field] = data[field];
        }
    }

    if (data.skills !== undefined) {
        profile.skills = normalizeSkills(data.skills);
    }

    profile.profileCompletionPercentage = calculateProfileCompletion(profile);
    await profile.save();

    if (profile.resumeId && typeof profile.populate === "function") {
        await profile.populate("resumeId");
    }

    return profile;
}

/**
 * Authorized recruiter/admin view of a candidate profile.
 * Access is granted ONLY if the candidate has applied to a job owned by the recruiter's organization.
 * Returns 404 otherwise to prevent enumerating candidates outside the hiring workflow.
 */
async function getCandidateProfileForRecruiter(actor, candidateIdParam) {
    const organizationId = requireOrganizationId(actor);

    // Support lookup by either CandidateProfile._id or User._id
    let profile = await CandidateProfile.findById(candidateIdParam);
    const targetUserId = profile ? profile.userId : candidateIdParam;

    const authorizedApplication = await Application.findOne({
        organizationId,
        candidateId: targetUserId
    }).select("_id");

    if (!authorizedApplication) {
        throw AppError.notFound("Candidate profile not found", "CANDIDATE_NOT_FOUND");
    }

    if (!profile) {
        profile = await CandidateProfile.findOne({ userId: targetUserId });
    }

    if (!profile) {
        throw AppError.notFound("Candidate profile not found", "CANDIDATE_NOT_FOUND");
    }

    // Only expose resume metadata when that exact resume is attached to an application
    // belonging to the recruiter's organization and owned by this candidate.
    if (profile.resumeId) {
        const attachedApplication = await Application.findOne({
            organizationId,
            candidateId: targetUserId,
            resumeId: profile.resumeId
        }).select("_id");

        if (attachedApplication) {
            if (typeof profile.populate === "function") {
                await profile.populate("resumeId");
            }
        } else {
            profile.resumeId = null;
        }
    }

    return profile;
}

module.exports = {
    getMyProfile,
    updateMyProfile,
    getCandidateProfileForRecruiter
};
