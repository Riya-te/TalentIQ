const organizationService = require("../services/organization.service");
const { sendSuccess, sendCreated } = require("../utils/apiResponse");

async function getOrganization(req, res) {
    const organization = await organizationService.getOrganization(req.user);
    return sendSuccess(res, { statusCode: 200, data: { organization } });
}

async function getOrganizationOverview(req, res) {
    const data = await organizationService.getOrganizationOverview(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function updateOrganization(req, res) {
    const organization = await organizationService.updateOrganization(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Organization updated successfully",
        data: { organization }
    });
}

async function listMembers(req, res) {
    const members = await organizationService.listMembers(req.user);
    return sendSuccess(res, { statusCode: 200, data: { members } });
}

async function getMember(req, res) {
    const member = await organizationService.getMemberById(req.user, req.params.id);
    return sendSuccess(res, { statusCode: 200, data: { member } });
}

async function updateMemberStatus(req, res) {
    const member = await organizationService.updateMemberStatus(
        req.user,
        req.params.id,
        req.body.status
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Member status updated",
        data: { member }
    });
}

async function updateMemberRole(req, res) {
    const member = await organizationService.updateMemberRole(
        req.user,
        req.params.id,
        req.body.role
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Member role updated",
        data: { member }
    });
}

async function createInvitation(req, res) {
    const result = await organizationService.createInvitation(req.user, req.body.email);
    return sendCreated(res, result, "Recruiter invitation created");
}

async function listInvitations(req, res) {
    const invitations = await organizationService.listInvitations(req.user);
    return sendSuccess(res, { statusCode: 200, data: { invitations } });
}

async function revokeInvitation(req, res) {
    const invitation = await organizationService.revokeInvitation(req.user, req.params.id);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Invitation revoked",
        data: { invitation }
    });
}

module.exports = {
    getOrganization,
    getOrganizationOverview,
    updateOrganization,
    listMembers,
    getMember,
    updateMemberStatus,
    updateMemberRole,
    createInvitation,
    listInvitations,
    revokeInvitation
};
