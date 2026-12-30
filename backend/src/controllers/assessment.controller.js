const candidateAssessmentService = require("../services/candidateAssessment.service");
const orgAssessmentService = require("../services/orgAssessment.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

// Candidate handlers
async function listAvailable(req, res) {
    const data = await candidateAssessmentService.listAvailableAssessments(req.user, req.validatedQuery || {});
    return sendSuccess(res, { statusCode: 200, data });
}

async function getDetails(req, res) {
    const data = await candidateAssessmentService.getAssessmentDetails(req.user, req.params.id);
    return sendSuccess(res, { statusCode: 200, data });
}

async function startAttempt(req, res) {
    const data = await candidateAssessmentService.startOrResumeAttempt(req.user, req.params.id, req.body || {});
    return sendSuccess(res, { statusCode: data.resumed ? 200 : 201, data });
}

async function saveAnswers(req, res) {
    const data = await candidateAssessmentService.saveAttemptAnswers(req.user, req.params.attemptId, req.body || {});
    return sendSuccess(res, { statusCode: 200, data });
}

async function submitAttempt(req, res) {
    const data = await candidateAssessmentService.submitAttempt(req.user, req.params.attemptId, req.body || {});
    return sendSuccess(res, { statusCode: 200, message: "Assessment submitted successfully", data });
}

async function listMyAttempts(req, res) {
    const data = await candidateAssessmentService.getCandidateAttempts(req.user, req.validatedQuery || {});
    return sendSuccess(res, { statusCode: 200, data });
}

async function getMyAttemptResult(req, res) {
    const data = await candidateAssessmentService.getAttemptResult(req.user, req.params.attemptId);
    return sendSuccess(res, { statusCode: 200, data });
}

async function listMyCoupons(req, res) {
    const coupons = await candidateAssessmentService.listCandidateCoupons(req.user);
    return sendSuccess(res, { statusCode: 200, data: { coupons } });
}

// Organization Admin & Recruiter handlers
async function listGlobalLibrary(req, res) {
    const result = await orgAssessmentService.listGlobalLibraryQuestions(req.validatedQuery || {}, req.user);
    return sendPaginated(res, result);
}

async function listOrgQuestions(req, res) {
    const result = await orgAssessmentService.listOrgQuestions(req.user, req.validatedQuery || {});
    return sendPaginated(res, result);
}

async function createOrgQuestion(req, res) {
    const question = await orgAssessmentService.createOrgQuestion(req.user, req.body, req.id);
    return sendCreated(res, { question }, "Organization question created");
}

async function updateOrgQuestion(req, res) {
    const question = await orgAssessmentService.updateOrgQuestion(req.user, req.params.id, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Organization question updated", data: { question } });
}

async function deleteOrgQuestion(req, res) {
    const data = await orgAssessmentService.deleteOrgQuestion(req.user, req.params.id, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Organization question deleted", data });
}

async function listOrgAssessments(req, res) {
    const publishedOnly = req.user.role === "recruiter";
    const assessments = await orgAssessmentService.listOrgAssessments(req.user, { publishedOnly });
    return sendSuccess(res, { statusCode: 200, data: { assessments } });
}

async function getOrgAssessment(req, res) {
    const assessment = await orgAssessmentService.getOrgAssessment(req.user, req.params.id);
    return sendSuccess(res, { statusCode: 200, data: { assessment } });
}

async function createOrgAssessment(req, res) {
    const assessment = await orgAssessmentService.createOrgAssessment(req.user, req.body, req.id);
    return sendCreated(res, { assessment }, "Organization assessment created");
}

async function updateOrgAssessment(req, res) {
    const assessment = await orgAssessmentService.updateOrgAssessment(req.user, req.params.id, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Organization assessment updated", data: { assessment } });
}

async function assignAssessment(req, res) {
    const assignment = await orgAssessmentService.assignAssessmentToCandidate(req.user, req.params.id, req.body, req.id);
    return sendCreated(res, { assignment }, "Assessment assigned to candidate");
}

async function listOrgAssignments(req, res) {
    const result = await orgAssessmentService.listOrgAssignments(req.user, req.validatedQuery || {});
    return sendPaginated(res, result);
}

async function getOrgAttemptResult(req, res) {
    const data = await orgAssessmentService.getOrgAttemptResult(req.user, req.params.attemptId);
    return sendSuccess(res, { statusCode: 200, data });
}

async function getOrgAnalytics(req, res) {
    const data = await orgAssessmentService.getOrgAssessmentAnalytics(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function exportOrgAnalyticsCsv(req, res) {
    const csv = await orgAssessmentService.exportOrgAssessmentCsv(req.user);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="talentiq-org-assessments.csv"');
    return res.status(200).send(csv);
}

async function updateRecruiterPermissions(req, res) {
    const member = await orgAssessmentService.updateRecruiterPermissions(req.user, req.params.id, req.body, req.id);
    return sendSuccess(res, { statusCode: 200, message: "Recruiter permissions updated", data: { member } });
}

module.exports = {
    listAvailable,
    getDetails,
    startAttempt,
    saveAnswers,
    submitAttempt,
    listMyAttempts,
    getMyAttemptResult,
    listMyCoupons,
    listGlobalLibrary,
    listOrgQuestions,
    createOrgQuestion,
    updateOrgQuestion,
    deleteOrgQuestion,
    listOrgAssessments,
    getOrgAssessment,
    createOrgAssessment,
    updateOrgAssessment,
    assignAssessment,
    listOrgAssignments,
    getOrgAttemptResult,
    getOrgAnalytics,
    exportOrgAnalyticsCsv,
    updateRecruiterPermissions
};
