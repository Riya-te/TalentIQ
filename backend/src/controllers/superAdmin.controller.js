const superAdminService = require("../services/superAdmin.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function getOverview(_req, res) {
    const data = await superAdminService.getOverview();
    return sendSuccess(res, { statusCode: 200, data });
}

async function listPayments(req, res) {
    const result = await superAdminService.listPayments(req.validatedQuery);
    return sendPaginated(res, result);
}

async function listRefunds(req, res) {
    const result = await superAdminService.listRefunds(req.validatedQuery);
    return sendPaginated(res, result);
}

async function recordRefund(req, res) {
    const data = await superAdminService.recordRefund(req.user, req.body, req.id);
    return sendCreated(res, data, "Refund record created");
}

async function listInvoices(req, res) {
    const result = await superAdminService.listInvoices(req.validatedQuery);
    return sendPaginated(res, result);
}

async function getSubscriptions(_req, res) {
    const data = await superAdminService.getSubscriptionsOverview();
    return sendSuccess(res, { statusCode: 200, data });
}

async function listUsers(req, res) {
    const result = await superAdminService.listUsers(req.validatedQuery);
    return sendPaginated(res, result);
}

async function updateUserStatus(req, res) {
    const user = await superAdminService.updateUserStatus(
        req.user,
        req.params.id,
        req.body,
        req.id
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "User status updated",
        data: { user }
    });
}

async function listOrganizations(req, res) {
    const result = await superAdminService.listOrganizations(req.validatedQuery);
    return sendPaginated(res, result);
}

async function updateOrganizationVerification(req, res) {
    const organization = await superAdminService.updateOrganizationVerification(
        req.user,
        req.params.id,
        req.body,
        req.id
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Organization verification updated",
        data: { organization }
    });
}

async function updateOrganizationStatus(req, res) {
    const organization = await superAdminService.updateOrganizationStatus(
        req.user,
        req.params.id,
        req.body,
        req.id
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Organization status updated",
        data: { organization }
    });
}

async function listExpenses(req, res) {
    const result = await superAdminService.listExpenses(req.validatedQuery);
    return sendPaginated(res, result);
}

async function createExpense(req, res) {
    const expense = await superAdminService.createExpense(req.user, req.body, req.id);
    return sendCreated(res, { expense }, "Expense recorded");
}

async function deleteExpense(req, res) {
    const result = await superAdminService.deleteExpense(req.user, req.params.id, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Expense deleted", data: result });
}

async function getUsage(_req, res) {
    const data = await superAdminService.getUsageAnalytics();
    return sendSuccess(res, { statusCode: 200, data });
}

async function getAssessments(_req, res) {
    const data = await superAdminService.getAssessmentsOverview();
    return sendSuccess(res, { statusCode: 200, data });
}

async function listAuditLogs(req, res) {
    const result = await superAdminService.listAuditLogs(req.validatedQuery);
    return sendPaginated(res, result);
}

module.exports = {
    getOverview,
    listPayments,
    listRefunds,
    recordRefund,
    listInvoices,
    getSubscriptions,
    listUsers,
    updateUserStatus,
    listOrganizations,
    updateOrganizationVerification,
    updateOrganizationStatus,
    listExpenses,
    createExpense,
    deleteExpense,
    getUsage,
    getAssessments,
    listAuditLogs
};
