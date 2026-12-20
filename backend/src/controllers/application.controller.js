const applicationService = require("../services/application.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function applyToJob(req, res) {
    const application = await applicationService.applyToJob(req.user, req.body);
    return sendCreated(res, { application }, "Application submitted successfully");
}

async function listMyApplications(req, res) {
    const result = await applicationService.listMyApplications(
        req.user,
        req.validatedQuery || req.query
    );
    return sendPaginated(res, result);
}

async function listJobApplications(req, res) {
    const result = await applicationService.listJobApplications(
        req.user,
        req.params.jobId,
        req.validatedQuery || req.query
    );
    return sendPaginated(res, result);
}

async function getApplication(req, res) {
    const application = await applicationService.getApplicationById(
        req.user,
        req.params.applicationId
    );
    return sendSuccess(res, { statusCode: 200, data: { application } });
}

async function withdrawApplication(req, res) {
    const application = await applicationService.withdrawApplication(
        req.user,
        req.params.applicationId
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Application withdrawn successfully",
        data: { application }
    });
}

async function updateApplicationStatus(req, res) {
    const application = await applicationService.updateApplicationStatus(
        req.user,
        req.params.applicationId,
        req.body
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: `Application status updated to "${application.status}"`,
        data: { application }
    });
}

async function updateRecruiterNotes(req, res) {
    const application = await applicationService.updateRecruiterNotes(
        req.user,
        req.params.applicationId,
        req.body.recruiterNotes
    );
    return sendSuccess(res, {
        statusCode: 200,
        message: "Recruiter notes updated",
        data: { application }
    });
}

module.exports = {
    applyToJob,
    listMyApplications,
    listJobApplications,
    getApplication,
    withdrawApplication,
    updateApplicationStatus,
    updateRecruiterNotes
};
