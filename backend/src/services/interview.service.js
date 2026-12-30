const { Interview } = require("../models/Interview");
const { Application } = require("../models/Application");
const { recordAuditLog } = require("./auditLog.service");
const { requireOrganizationId } = require("../utils/tenant");
const { parsePagination } = require("../utils/pagination");
const AppError = require("../utils/AppError");

async function scheduleInterview(actor, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const appDoc = await Application.findOne({ _id: data.applicationId, organizationId })
        .select("_id jobId candidateId organizationId status")
        .lean();
    if (!appDoc) {
        throw AppError.notFound("Application not found in your organization.", "APPLICATION_NOT_FOUND");
    }

    const scheduledAt = new Date(data.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
        throw AppError.badRequest("Invalid interview date.");
    }

    const interview = await Interview.create({
        organizationId,
        applicationId: appDoc._id,
        jobId: appDoc.jobId,
        candidateId: appDoc.candidateId,
        scheduledBy: actor._id,
        interviewerIds: data.interviewerIds || [],
        roundName: data.roundName,
        scheduledAt,
        durationMinutes: data.durationMinutes || 45,
        mode: data.mode || "online",
        meetingLinkOrLocation: data.meetingLinkOrLocation || "",
        status: "scheduled"
    });

    await recordAuditLog({
        actor,
        action: "interview.scheduled",
        category: "organization",
        targetType: "Interview",
        targetId: interview._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Scheduled "${interview.roundName}" interview`
    });

    return interview;
}

async function listOrgInterviews(actor, query = {}) {
    const organizationId = requireOrganizationId(actor);
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    const filter = { organizationId };
    if (query.status) filter.status = query.status;

    const [items, total] = await Promise.all([
        Interview.find(filter)
            .sort({ scheduledAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("+feedback")
            .populate("candidateId", "fullName email")
            .populate("jobId", "title")
            .populate("scheduledBy", "fullName email")
            .lean(),
        Interview.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function updateOrgInterview(actor, interviewId, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const interview = await Interview.findOne({ _id: interviewId, organizationId });
    if (!interview) {
        throw AppError.notFound("Interview not found.", "INTERVIEW_NOT_FOUND");
    }

    for (const field of ["roundName", "durationMinutes", "mode", "meetingLinkOrLocation", "status"]) {
        if (data[field] !== undefined) interview[field] = data[field];
    }
    if (data.scheduledAt !== undefined) {
        const dt = new Date(data.scheduledAt);
        if (Number.isNaN(dt.getTime())) throw AppError.badRequest("Invalid scheduledAt date.");
        interview.scheduledAt = dt;
    }

    await interview.save();

    await recordAuditLog({
        actor,
        action: "interview.updated",
        category: "organization",
        targetType: "Interview",
        targetId: interview._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Updated interview "${interview.roundName}" (${interview.status})`
    });

    return interview;
}

async function submitInterviewFeedback(actor, interviewId, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const interview = await Interview.findOne({ _id: interviewId, organizationId }).select("+feedback");
    if (!interview) {
        throw AppError.notFound("Interview not found.", "INTERVIEW_NOT_FOUND");
    }

    interview.feedback = {
        rating: data.rating,
        strengths: data.strengths || "",
        concerns: data.concerns || "",
        recommendation: data.recommendation,
        notes: data.notes || "",
        submittedBy: actor._id,
        submittedAt: new Date()
    };
    interview.status = "completed";
    await interview.save();

    await recordAuditLog({
        actor,
        action: "interview.feedback_submitted",
        category: "organization",
        targetType: "Interview",
        targetId: interview._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: `Submitted feedback for interview "${interview.roundName}"`
    });

    return interview;
}

/**
 * Candidate interview schedule view.
 * STRICT PRIVACY: internal `feedback` and `notes` are NEVER selected or returned!
 */
async function listMyInterviews(actor) {
    return Interview.find({ candidateId: actor._id })
        .sort({ scheduledAt: -1 })
        .select("organizationId jobId roundName scheduledAt durationMinutes mode meetingLinkOrLocation status")
        .populate("organizationId", "name")
        .populate("jobId", "title")
        .lean();
}

module.exports = {
    scheduleInterview,
    listOrgInterviews,
    updateOrgInterview,
    submitInterviewFeedback,
    listMyInterviews
};
