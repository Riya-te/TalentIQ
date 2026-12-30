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

async function getPaymentDetail(req, res) {
    const data = await superAdminService.getPaymentById(req.params.id);
    return sendSuccess(res, { statusCode: 200, data });
}

async function exportPayments(req, res) {
    const csv = await superAdminService.exportPaymentsCsv(req.validatedQuery || {});
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="talentiq-payments-report.csv"');
    return res.status(200).send(csv);
}

async function getFinancialReport(_req, res) {
    const data = await superAdminService.getFinancialReport();
    return sendSuccess(res, { statusCode: 200, data });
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

async function generateInvoice(req, res) {
    const data = await superAdminService.generateInvoice(req.user, req.body, req.id);
    return sendSuccess(res, {
        statusCode: data.created ? 201 : 200,
        message: data.created ? "Payment receipt generated" : "Payment receipt already exists",
        data
    });
}

async function downloadInvoice(req, res) {
    const { filename, html } = await superAdminService.getInvoiceDownloadHtml(req.params.id);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(html);
}

async function getSubscriptions(req, res) {
    const data = await superAdminService.getSubscriptionsOverview(req.validatedQuery || {});
    return sendSuccess(res, { statusCode: 200, data });
}

async function listUsers(req, res) {
    const result = await superAdminService.listUsers(req.validatedQuery);
    return sendPaginated(res, result);
}

async function getUserDetail(req, res) {
    const data = await superAdminService.getUserDetail(req.params.id);
    return sendSuccess(res, { statusCode: 200, data });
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

async function getOrganizationDetail(req, res) {
    const data = await superAdminService.getOrganizationDetail(req.params.id);
    return sendSuccess(res, { statusCode: 200, data });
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

async function getUsage(req, res) {
    const data = await superAdminService.getUsageAnalytics(req.validatedQuery || {});
    return sendSuccess(res, { statusCode: 200, data });
}

async function listUsageEvents(req, res) {
    const result = await superAdminService.listUsageEvents(req.validatedQuery || {});
    return sendPaginated(res, result);
}

async function getAssessments(_req, res) {
    const data = await superAdminService.getAssessmentsOverview();
    return sendSuccess(res, { statusCode: 200, data });
}

async function listAuditLogs(req, res) {
    const result = await superAdminService.listAuditLogs(req.validatedQuery);
    return sendPaginated(res, result);
}

async function exportAuditLogs(req, res) {
    const csv = await superAdminService.exportAuditLogsCsv(req.validatedQuery || {});
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="talentiq-audit-logs.csv"');
    return res.status(200).send(csv);
}

async function getSettings(_req, res) {
    const data = await superAdminService.getPlatformSettings();
    return sendSuccess(res, { statusCode: 200, data });
}

async function updateSettings(req, res) {
    const data = await superAdminService.updatePlatformSettings(req.user, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Platform settings saved", data });
}

module.exports = {
    getOverview,
    listPayments,
    getPaymentDetail,
    exportPayments,
    getFinancialReport,
    listRefunds,
    recordRefund,
    listInvoices,
    generateInvoice,
    downloadInvoice,
    getSubscriptions,
    listUsers,
    getUserDetail,
    updateUserStatus,
    listOrganizations,
    getOrganizationDetail,
    updateOrganizationVerification,
    updateOrganizationStatus,
    listExpenses,
    createExpense,
    deleteExpense,
    getUsage,
    listUsageEvents,
    getAssessments,
    listAuditLogs,
    exportAuditLogs,
    getSettings,
    updateSettings
};
