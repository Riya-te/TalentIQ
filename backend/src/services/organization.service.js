const { Organization } = require("../models/Organization");
const { User } = require("../models/User");
const { Invitation } = require("../models/Invitation");
const { Job } = require("../models/Job");
const { Application } = require("../models/Application");
const AppError = require("../utils/AppError");
const { scopeToOrganization, requireOrganizationId } = require("../utils/tenant");
const { generateOpaqueToken, hashToken } = require("../utils/tokens");
const { revokeAllUserSessions } = require("./auth.service");

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function getOrganization(actor) {
    const organizationId = requireOrganizationId(actor);
    const organization = await Organization.findById(organizationId);
    if (!organization) {
        throw AppError.notFound("Organization not found");
    }
    return organization;
}

async function updateOrganization(actor, data) {
    const organizationId = requireOrganizationId(actor);
    const updates = {};
    for (const key of ["name", "companyEmail", "website", "industry"]) {
        if (data[key] !== undefined) {
            updates[key] = data[key];
        }
    }

    const updated = await Organization.findByIdAndUpdate(
        organizationId,
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
        throw AppError.notFound("Organization not found");
    }
    return updated;
}

async function listMembers(actor) {
    return User.find(scopeToOrganization(actor)).sort({ createdAt: -1 });
}

async function getMemberById(actor, memberId) {
    const member = await User.findOne(scopeToOrganization(actor, { _id: memberId }));
    if (!member) {
        throw AppError.notFound("Organization member not found");
    }
    return member;
}

async function updateMemberStatus(actor, memberId, status) {
    if (String(actor._id) === String(memberId) && status !== "active") {
        throw AppError.badRequest("You cannot deactivate or suspend your own admin account");
    }

    const member = await User.findOne(scopeToOrganization(actor, { _id: memberId }));
    if (!member) {
        throw AppError.notFound("Organization member not found");
    }

    member.status = status;
    await member.save();

    if (status !== "active") {
        await revokeAllUserSessions(member._id);
    }

    return member;
}

async function updateMemberRole(actor, memberId, role) {
    const member = await User.findOne(scopeToOrganization(actor, { _id: memberId }));
    if (!member) {
        throw AppError.notFound("Organization member not found");
    }

    if (member.role === "admin" && role !== "admin") {
        const activeAdmins = await User.countDocuments(
            scopeToOrganization(actor, { role: "admin", status: "active" })
        );
        if (activeAdmins <= 1) {
            throw AppError.badRequest("Organization must retain at least one active admin");
        }
    }

    // role is marked immutable on the schema to prevent casual escalation;
    // update explicitly through the authorized admin service path.
    const updated = await User.findOneAndUpdate(
        scopeToOrganization(actor, { _id: memberId }),
        { $set: { role }, $inc: { tokenVersion: 1 } },
        { returnDocument: "after", runValidators: true }
    );

    return updated;
}

async function createInvitation(actor, email) {
    const organizationId = requireOrganizationId(actor);

    const existingMember = await User.findOne({ email }).select("_id");
    if (existingMember) {
        throw AppError.conflict("A user with this email already exists", "EMAIL_EXISTS");
    }

    const existingInvite = await Invitation.findOne(
        scopeToOrganization(actor, {
            email,
            status: "pending",
            expiresAt: { $gt: new Date() }
        })
    ).select("_id");

    if (existingInvite) {
        throw AppError.conflict("An active invitation already exists for this email", "INVITATION_EXISTS");
    }

    const rawToken = generateOpaqueToken(32);
    const invitation = await Invitation.create({
        organizationId,
        email,
        role: "recruiter",
        tokenHash: hashToken(rawToken),
        invitedBy: actor._id,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS)
    });

    return {
        invitation: invitation.toJSON ? invitation.toJSON() : invitation,
        // Returned so the invite workflow works end-to-end before an email provider is wired
        invitationToken: rawToken
    };
}

async function listInvitations(actor) {
    return Invitation.find(scopeToOrganization(actor)).sort({ createdAt: -1 });
}

async function revokeInvitation(actor, invitationId) {
    const invitation = await Invitation.findOneAndUpdate(
        scopeToOrganization(actor, { _id: invitationId, status: "pending" }),
        { $set: { status: "revoked" } },
        { returnDocument: "after" }
    );

    if (!invitation) {
        throw AppError.notFound("Pending invitation not found");
    }

    return invitation;
}

async function getOrganizationOverview(actor) {
    const organizationId = requireOrganizationId(actor);
    const [organization, members, pendingInvitations, jobs, applications] = await Promise.all([
        Organization.findById(organizationId),
        User.find(scopeToOrganization(actor)).select("role status").lean(),
        Invitation.countDocuments(
            scopeToOrganization(actor, { status: "pending", expiresAt: { $gt: new Date() } })
        ),
        Job.find(scopeToOrganization(actor)).select("status createdAt").lean(),
        Application.find(scopeToOrganization(actor)).select("status appliedAt").lean()
    ]);

    if (!organization) {
        throw AppError.notFound("Organization not found");
    }

    const activeMembers = members.filter((m) => m.status === "active").length;
    const publishedJobs = jobs.filter((j) => j.status === "published").length;
    const statusCounts = {};
    for (const a of applications) {
        statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
    }

    return {
        organization,
        metrics: {
            totalMembers: members.length,
            activeMembers,
            pendingInvitations,
            totalJobs: jobs.length,
            publishedJobs,
            totalApplications: applications.length,
            shortlistedCount: (statusCounts.shortlisted || 0) + (statusCounts.interview || 0),
            hiredCount: statusCounts.hired || 0
        },
        billing: {
            planId: "org_free",
            planName: "Starter (Free — Early Access)",
            billingStatus: "not_enforced",
            note: "Organization billing plans are in foundation mode. No charges are applied."
        }
    };
}

module.exports = {
    getOrganization,
    getOrganizationOverview,
    updateOrganization,
    listMembers,
    getMemberById,
    updateMemberStatus,
    updateMemberRole,
    createInvitation,
    listInvitations,
    revokeInvitation
};
