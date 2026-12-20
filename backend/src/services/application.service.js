const mongoose = require("mongoose");
const { Application, ACTIVE_APPLICATION_STATUSES } = require("../models/Application");
const { Job } = require("../models/Job");
const { Resume } = require("../models/Resume");
const AppError = require("../utils/AppError");
const { scopeToOrganization } = require("../utils/tenant");
const { parsePagination } = require("../utils/pagination");

const ALLOWED_RECRUITER_TRANSITIONS = {
    submitted: ["under_review", "shortlisted", "interview", "rejected"],
    under_review: ["shortlisted", "interview", "rejected"],
    shortlisted: ["interview", "hired", "rejected"],
    interview: ["shortlisted", "hired", "rejected"],
    hired: [],
    rejected: [],
    withdrawn: []
};

const WITHDRAWABLE_STATUSES = ["submitted", "under_review", "shortlisted", "interview"];

function stripRecruiterNotes(doc) {
    if (!doc) return null;
    const raw = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
    delete raw.recruiterNotes;
    delete raw.__v;
    return raw;
}

async function applyToJob(actor, data) {
    if (actor.role !== "candidate") {
        throw AppError.forbidden("Only candidates can apply to jobs", "FORBIDDEN");
    }

    const job = await Job.findById(data.jobId);
    if (!job || job.status !== "published") {
        throw AppError.badRequest("Applications are only accepted for published jobs", undefined, "JOB_NOT_OPEN");
    }

    if (job.applicationDeadline && job.applicationDeadline.getTime() < Date.now()) {
        throw AppError.badRequest("The application deadline for this job has passed", undefined, "DEADLINE_PASSED");
    }

    let resumeId = null;
    if (data.resumeId) {
        const resume = await Resume.findOne({ _id: data.resumeId, userId: actor._id }).select("_id");
        if (!resume) {
            throw AppError.badRequest("Selected resume was not found on your account", undefined, "RESUME_NOT_FOUND");
        }
        resumeId = resume._id;
    } else {
        const currentResume = await Resume.findOne({ userId: actor._id, isCurrent: true })
            .sort({ uploadedAt: -1 })
            .select("_id");
        resumeId = currentResume ? currentResume._id : null;
    }

    const existing = await Application.findOne({
        jobId: job._id,
        candidateId: actor._id,
        status: { $in: ACTIVE_APPLICATION_STATUSES }
    }).select("_id");

    if (existing) {
        throw AppError.conflict(
            "You already have an active application for this job",
            "DUPLICATE_APPLICATION"
        );
    }

    const session = await mongoose.startSession();
    let created = null;

    try {
        await session.withTransaction(async () => {
            const [appDoc] = await Application.create(
                [
                    {
                        jobId: job._id,
                        candidateId: actor._id,
                        organizationId: job.organizationId,
                        resumeId,
                        coverLetter: data.coverLetter || "",
                        status: "submitted",
                        statusHistory: [
                            {
                                actor: actor._id,
                                actorRole: actor.role,
                                previousStatus: null,
                                newStatus: "submitted",
                                note: "Application submitted",
                                changedAt: new Date()
                            }
                        ],
                        appliedAt: new Date()
                    }
                ],
                { session }
            );
            created = appDoc;
        });
    } catch (err) {
        if (err && err.code === 11000) {
            throw AppError.conflict(
                "You already have an active application for this job",
                "DUPLICATE_APPLICATION"
            );
        }
        throw err;
    } finally {
        await session.endSession();
    }

    return stripRecruiterNotes(created);
}

async function listMyApplications(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { candidateId: actor._id };
    if (query.status) filter.status = query.status;

    const sort = { appliedAt: query.sortOrder === "asc" ? 1 : -1 };

    const [items, total] = await Promise.all([
        Application.find(filter)
            .populate("jobId", "title slug location employmentType workplaceType status applicationDeadline organizationId")
            .populate("resumeId")
            .sort(sort)
            .skip(skip)
            .limit(limit),
        Application.countDocuments(filter)
    ]);

    return {
        items: items.map(stripRecruiterNotes),
        page,
        limit,
        total
    };
}

async function listJobApplications(actor, jobId, query = {}) {
    const job = await Job.findOne(scopeToOrganization(actor, { _id: jobId })).select("_id organizationId");
    if (!job) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }

    const { page, limit, skip } = parsePagination(query);
    const filter = scopeToOrganization(actor, { jobId: job._id });
    if (query.status) filter.status = query.status;

    const sort = { appliedAt: query.sortOrder === "asc" ? 1 : -1 };

    const [items, total] = await Promise.all([
        Application.find(filter)
            .select("+recruiterNotes")
            .populate("candidateId", "fullName email profile")
            .populate("resumeId")
            .sort(sort)
            .skip(skip)
            .limit(limit),
        Application.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getApplicationById(actor, applicationId) {
    if (actor.role === "candidate") {
        const application = await Application.findOne({
            _id: applicationId,
            candidateId: actor._id
        })
            .populate("jobId", "title slug location employmentType workplaceType status applicationDeadline organizationId")
            .populate("resumeId");

        if (!application) {
            throw AppError.notFound("Application not found", "APPLICATION_NOT_FOUND");
        }
        return stripRecruiterNotes(application);
    }

    const application = await Application.findOne(scopeToOrganization(actor, { _id: applicationId }))
        .select("+recruiterNotes")
        .populate("jobId", "title slug status location employmentType workplaceType")
        .populate("candidateId", "fullName email profile")
        .populate("resumeId");

    if (!application) {
        throw AppError.notFound("Application not found", "APPLICATION_NOT_FOUND");
    }

    return application;
}

async function withdrawApplication(actor, applicationId) {
    const application = await Application.findOne({
        _id: applicationId,
        candidateId: actor._id
    });

    if (!application) {
        throw AppError.notFound("Application not found", "APPLICATION_NOT_FOUND");
    }

    if (!WITHDRAWABLE_STATUSES.includes(application.status)) {
        throw AppError.badRequest(
            `Cannot withdraw an application with status "${application.status}"`,
            undefined,
            "INVALID_STATUS_TRANSITION"
        );
    }

    const previousStatus = application.status;
    application.status = "withdrawn";
    application.statusHistory.push({
        actor: actor._id,
        actorRole: actor.role,
        previousStatus,
        newStatus: "withdrawn",
        note: "Withdrawn by candidate",
        changedAt: new Date()
    });
    await application.save();

    return stripRecruiterNotes(application);
}

async function updateApplicationStatus(actor, applicationId, { status, note = "" }) {
    const application = await Application.findOne(
        scopeToOrganization(actor, { _id: applicationId })
    ).select("+recruiterNotes");

    if (!application) {
        throw AppError.notFound("Application not found", "APPLICATION_NOT_FOUND");
    }

    const allowed = ALLOWED_RECRUITER_TRANSITIONS[application.status] || [];
    if (!allowed.includes(status)) {
        throw AppError.badRequest(
            `Cannot transition application status from "${application.status}" to "${status}"`,
            undefined,
            "INVALID_STATUS_TRANSITION"
        );
    }

    const previousStatus = application.status;
    application.status = status;
    application.statusHistory.push({
        actor: actor._id,
        actorRole: actor.role,
        previousStatus,
        newStatus: status,
        note: note || "",
        changedAt: new Date()
    });
    await application.save();

    return application;
}

async function updateRecruiterNotes(actor, applicationId, recruiterNotes) {
    const application = await Application.findOneAndUpdate(
        scopeToOrganization(actor, { _id: applicationId }),
        { $set: { recruiterNotes } },
        { returnDocument: "after", runValidators: true }
    ).select("+recruiterNotes");

    if (!application) {
        throw AppError.notFound("Application not found", "APPLICATION_NOT_FOUND");
    }

    return application;
}

module.exports = {
    ALLOWED_RECRUITER_TRANSITIONS,
    WITHDRAWABLE_STATUSES,
    applyToJob,
    listMyApplications,
    listJobApplications,
    getApplicationById,
    withdrawApplication,
    updateApplicationStatus,
    updateRecruiterNotes
};
