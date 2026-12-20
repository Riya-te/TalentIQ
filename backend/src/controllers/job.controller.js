const jobService = require("../services/job.service");
const { sendSuccess, sendCreated, sendPaginated } = require("../utils/apiResponse");

async function createJob(req, res) {
    const job = await jobService.createJob(req.user, req.body);
    return sendCreated(res, { job }, "Job created successfully");
}

async function listOrganizationJobs(req, res) {
    const result = await jobService.listOrganizationJobs(req.user, req.validatedQuery || req.query);
    return sendPaginated(res, result);
}

async function getOrganizationJob(req, res) {
    const job = await jobService.getOrganizationJobById(req.user, req.params.jobId);
    return sendSuccess(res, { statusCode: 200, data: { job } });
}

async function updateJob(req, res) {
    const job = await jobService.updateJob(req.user, req.params.jobId, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Job updated successfully",
        data: { job }
    });
}

async function updateJobStatus(req, res) {
    const job = await jobService.updateJobStatus(req.user, req.params.jobId, req.body.status);
    return sendSuccess(res, {
        statusCode: 200,
        message: `Job status updated to "${job.status}"`,
        data: { job }
    });
}

async function deleteJob(req, res) {
    const result = await jobService.deleteJob(req.user, req.params.jobId);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Job deleted successfully",
        data: result
    });
}

async function listPublicJobs(req, res) {
    const result = await jobService.listPublicJobs(req.validatedQuery || req.query);
    return sendPaginated(res, result);
}

async function getPublicJob(req, res) {
    const job = await jobService.getPublicJobById(req.params.jobId);
    return sendSuccess(res, { statusCode: 200, data: { job } });
}

module.exports = {
    createJob,
    listOrganizationJobs,
    getOrganizationJob,
    updateJob,
    updateJobStatus,
    deleteJob,
    listPublicJobs,
    getPublicJob
};
