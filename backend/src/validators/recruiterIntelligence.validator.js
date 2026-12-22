const { z } = require("zod");
const { APPLICATION_STATUSES } = require("../models/Application");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const jobIdParamSchema = z.object({
    jobId: z.string().trim().regex(objectIdRegex, "Invalid job ID format")
});

const rankingQuerySchema = z.object({
    skills: z.string().trim().max(400).optional(),
    status: z.enum(APPLICATION_STATUSES).optional(),
    minExperience: z.coerce.number().min(0).max(50).optional(),
    minCoverage: z.coerce.number().min(0).max(100).optional(),
    minSimilarity: z.coerce.number().min(0).max(1).optional(),
    sortBy: z
        .enum(["skill_coverage", "lexical_similarity", "experience", "applied_at"])
        .default("skill_coverage"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
});

const compareApplicationsSchema = z
    .object({
        applicationIds: z
            .array(z.string().trim().regex(objectIdRegex, "Invalid application ID format"))
            .min(2, "Select at least 2 candidates to compare")
            .max(3, "You can compare up to 3 candidates at a time")
            .refine(
                (ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length,
                { message: "Duplicate application IDs cannot be compared" }
            )
    })
    .strict();

module.exports = {
    jobIdParamSchema,
    rankingQuerySchema,
    compareApplicationsSchema
};
