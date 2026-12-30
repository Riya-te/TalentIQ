const hierarchyReportsService = require("../services/hierarchyReports.service");
const { sendSuccess } = require("../utils/apiResponse");

async function getRecruiterReport(req, res) {
    const data = await hierarchyReportsService.getRecruiterReport(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function getOrganizationReport(req, res) {
    const data = await hierarchyReportsService.getOrganizationReport(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function getOrganizationBilling(req, res) {
    const data = await hierarchyReportsService.getOrganizationBilling(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function updateOrganizationPolicies(req, res) {
    const data = await hierarchyReportsService.updateOrganizationPolicies(req.user, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Organization policies updated", data });
}

async function getConsolidatedOrgReport(_req, res) {
    const data = await hierarchyReportsService.getConsolidatedOrgReport();
    return sendSuccess(res, { statusCode: 200, data });
}

module.exports = {
    getRecruiterReport,
    getOrganizationReport,
    getOrganizationBilling,
    updateOrganizationPolicies,
    getConsolidatedOrgReport
};
