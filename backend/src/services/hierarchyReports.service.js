const { User } = require("../models/User");
const { Organization, DEFAULT_ORG_POLICIES } = require("../models/Organization");
const { Job } = require("../models/Job");
const { Application } = require("../models/Application");
const { Assessment } = require("../models/Assessment");
const { AssessmentAssignment } = require("../models/AssessmentAssignment");
const { AssessmentAttempt } = require("../models/AssessmentAttempt");
const { Interview } = require("../models/Interview");
const { recordAuditLog } = require("./auditLog.service");
const { requireOrganizationId } = require("../utils/tenant");
const AppError = require("../utils/AppError");

async function getRecruiterReport(actor) {
    const organizationId = requireOrganizationId(actor);
    const [jobs, applications, assignments, attempts, interviews] = await Promise.all([
        Job.find({ organizationId }).select("status createdBy").lean(),
        Application.find({ organizationId }).select("status").lean(),
        AssessmentAssignment.find({ organizationId, assignedBy: actor._id }).select("status").lean(),
        AssessmentAttempt.find({ organizationId, status: { $in: ["submitted", "auto_submitted"] } })
            .select("percentage")
            .lean(),
        Interview.find({ organizationId, scheduledBy: actor._id }).select("status").lean()
    ]);

    const myJobs = jobs.filter((j) => String(j.createdBy) === String(actor._id));
    const shortlisted = applications.filter((a) => ["shortlisted", "interview", "hired"].includes(a.status)).length;
    const hired = applications.filter((a) => a.status === "hired").length;
    const completedAssignments = assignments.filter((a) => a.status === "completed").length;
    const avgScore = attempts.length > 0
        ? Number((attempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / attempts.length).toFixed(1))
        : 0;

    return {
        jobsManaged: myJobs.length,
        totalOrgJobs: jobs.length,
        applicationsReceived: applications.length,
        candidatesShortlisted: shortlisted,
        hiringOutcomes: { hired },
        assessmentsAssigned: assignments.length,
        assessmentsCompleted: completedAssignments,
        assessmentCompletionRate: assignments.length > 0
            ? Number(((completedAssignments / assignments.length) * 100).toFixed(1))
            : 0,
        averageCandidateScore: avgScore,
        interviewsScheduled: interviews.length,
        interviewsCompleted: interviews.filter((i) => i.status === "completed").length
    };
}

async function getOrganizationReport(actor) {
    const organizationId = requireOrganizationId(actor);
    const [members, jobs, applications, assignments, attempts, interviews] = await Promise.all([
        User.find({ organizationId, role: { $in: ["recruiter", "admin"] } })
            .select("fullName email role status permissions")
            .lean(),
        Job.find({ organizationId }).select("title status createdBy").lean(),
        Application.find({ organizationId }).select("jobId status").lean(),
        AssessmentAssignment.find({ organizationId }).select("assignedBy status").lean(),
        AssessmentAttempt.find({ organizationId, status: { $in: ["submitted", "auto_submitted"] } })
            .select("percentage")
            .lean(),
        Interview.find({ organizationId }).select("scheduledBy status").lean()
    ]);

    const jobStats = jobs.map((j) => {
        const jobApps = applications.filter((a) => String(a.jobId) === String(j._id));
        return {
            jobId: j._id,
            title: j.title,
            status: j.status,
            applications: jobApps.length,
            shortlisted: jobApps.filter((a) => ["shortlisted", "interview"].includes(a.status)).length,
            hired: jobApps.filter((a) => a.status === "hired").length
        };
    });

    const recruiterProductivity = members.map((m) => ({
        userId: m._id,
        fullName: m.fullName,
        email: m.email,
        role: m.role,
        jobsCreated: jobs.filter((j) => String(j.createdBy) === String(m._id)).length,
        assessmentsAssigned: assignments.filter((a) => String(a.assignedBy) === String(m._id)).length,
        interviewsScheduled: interviews.filter((i) => String(i.scheduledBy) === String(m._id)).length
    }));

    const hiredCount = applications.filter((a) => a.status === "hired").length;
    const completedAssignments = assignments.filter((a) => a.status === "completed").length;

    return {
        summary: {
            totalRecruiters: members.filter((m) => m.role === "recruiter").length,
            totalJobs: jobs.length,
            publishedJobs: jobs.filter((j) => j.status === "published").length,
            totalApplications: applications.length,
            hiredCount,
            applicationToHireRate: applications.length > 0
                ? Number(((hiredCount / applications.length) * 100).toFixed(1))
                : 0,
            assessmentsAssigned: assignments.length,
            assessmentsCompleted: completedAssignments,
            averageAssessmentScore: attempts.length > 0
                ? Number((attempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / attempts.length).toFixed(1))
                : 0,
            interviewsTotal: interviews.length,
            interviewsCompleted: interviews.filter((i) => i.status === "completed").length
        },
        jobStats,
        recruiterProductivity
    };
}

async function getOrganizationBilling(actor) {
    const organizationId = requireOrganizationId(actor);
    const org = await Organization.findById(organizationId)
        .select("name companyEmail website industry status verificationStatus policies createdAt")
        .lean();
    if (!org) throw AppError.notFound("Organization not found.");

    return {
        organization: org,
        billing: {
            planName: "Organization Foundation",
            billingStatus: "not_enforced",
            testModeNotice: "Organization billing enforcement is disabled. Platform Candidate Premium (₹199 / 30 days) is managed exclusively by Super Admin in Razorpay TEST MODE."
        },
        policies: { ...DEFAULT_ORG_POLICIES, ...(org.policies || {}) }
    };
}

async function updateOrganizationPolicies(actor, data, requestId = "") {
    const organizationId = requireOrganizationId(actor);
    const org = await Organization.findById(organizationId);
    if (!org) throw AppError.notFound("Organization not found.");

    const current = { ...DEFAULT_ORG_POLICIES, ...(org.policies || {}) };
    org.policies = {
        allowGlobalQuestionLibrary: data.allowGlobalQuestionLibrary ?? current.allowGlobalQuestionLibrary,
        requireOrgAdminPublishApproval: data.requireOrgAdminPublishApproval ?? current.requireOrgAdminPublishApproval,
        defaultPassingPercentage: data.defaultPassingPercentage ?? current.defaultPassingPercentage
    };
    await org.save();

    await recordAuditLog({
        actor,
        action: "organization.policies_updated",
        category: "organization",
        targetType: "Organization",
        targetId: org._id,
        organizationId,
        requestId,
        severity: "info",
        result: "success",
        summary: "Updated organization hiring and assessment policies",
        metadata: org.policies
    });

    return { policies: org.policies };
}

/**
 * Super Admin consolidated platform-wide report across ALL organizations.
 * Strictly exposes aggregated counts only (no private notes, resumes, or answer keys).
 */
async function getConsolidatedOrgReport() {
    const [orgs, users, jobs, apps, assessments, attempts] = await Promise.all([
        Organization.find({}).select("name companyEmail status verificationStatus createdAt").lean(),
        User.find({ role: { $in: ["recruiter", "admin"] } }).select("organizationId role status").lean(),
        Job.find({}).select("organizationId status").lean(),
        Application.find({}).select("organizationId status").lean(),
        Assessment.find({ scope: "organization" }).select("organizationId status").lean(),
        AssessmentAttempt.find({ organizationId: { $ne: null }, status: { $in: ["submitted", "auto_submitted"] } })
            .select("organizationId percentage")
            .lean()
    ]);

    return {
        organizations: orgs.map((org) => {
            const oid = String(org._id);
            const orgJobs = jobs.filter((j) => String(j.organizationId) === oid);
            const orgApps = apps.filter((a) => String(a.organizationId) === oid);
            const orgAttempts = attempts.filter((a) => String(a.organizationId) === oid);
            const avgScore = orgAttempts.length > 0
                ? Number((orgAttempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / orgAttempts.length).toFixed(1))
                : 0;
            return {
                _id: org._id,
                name: org.name,
                companyEmail: org.companyEmail,
                status: org.status,
                verificationStatus: org.verificationStatus || "unverified",
                recruiters: users.filter((u) => String(u.organizationId) === oid && u.role === "recruiter").length,
                jobsTotal: orgJobs.length,
                jobsPublished: orgJobs.filter((j) => j.status === "published").length,
                applicationsTotal: orgApps.length,
                hiredCount: orgApps.filter((a) => a.status === "hired").length,
                orgAssessments: assessments.filter((a) => String(a.organizationId) === oid).length,
                completedAttempts: orgAttempts.length,
                averageScore: avgScore
            };
        })
    };
}

module.exports = {
    getRecruiterReport,
    getOrganizationReport,
    getOrganizationBilling,
    updateOrganizationPolicies,
    getConsolidatedOrgReport
};
