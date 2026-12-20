const { z } = require("zod");
const { APPLICATION_STATUSES } = require("../models/Application");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const applicationIdParamSchema = z.object({
    applicationId: z.string().regex(objectIdRegex, "Invalid application ID format")
});

// .strict() blocks candidateId, organizationId, status, recruiterNotes injection
const createApplicationSchema = z
    .object({
        jobId: z.string().regex(objectIdRegex, "Invalid job ID format"),
        resumeId: z.string().regex(objectIdRegex, "Invalid resume ID format").optional(),
        coverLetter: z.string().trim().max(4000).optional()
    })
    .strict();

const updateApplicationStatusSchema = z
    .object({
        status: z.enum(APPLICATION_STATUSES.filter((s) => s !== "withdrawn")),
        note: z.string().trim().max(500).optional()
    })
    .strict();

const updateRecruiterNotesSchema = z
    .object({
        recruiterNotes: z.string().trim().max(4000)
    })
    .strict();

const listApplicationsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: z.enum(APPLICATION_STATUSES).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional()
});

module.exports = {
    applicationIdParamSchema,
    createApplicationSchema,
    updateApplicationStatusSchema,
    updateRecruiterNotesSchema,
    listApplicationsQuerySchema
};
