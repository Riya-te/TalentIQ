const { z } = require("zod");
const {
    JOB_STATUSES,
    EMPLOYMENT_TYPES,
    WORKPLACE_TYPES,
    EXPERIENCE_LEVELS
} = require("../models/Job");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const jobIdParamSchema = z.object({
    jobId: z.string().regex(objectIdRegex, "Invalid job ID format")
});

const stringListSchema = z
    .array(z.string().trim().min(1).max(160))
    .max(50);

const salaryRangeSchema = z
    .object({
        minimum: z.number().finite().min(0).nullable().optional(),
        maximum: z.number().finite().min(0).nullable().optional(),
        currency: z.string().trim().min(3).max(10).transform((v) => v.toUpperCase()).optional()
    })
    .strict()
    .refine(
        (val) =>
            val.minimum == null ||
            val.maximum == null ||
            val.maximum >= val.minimum,
        { message: "salaryRange.maximum must be greater than or equal to minimum", path: ["maximum"] }
    );

const optionalDeadlineSchema = z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .nullable()
    .optional();

// .strict() blocks organizationId, createdBy, updatedBy, status, slug injection
const createJobSchema = z
    .object({
        title: z.string().trim().min(3).max(140),
        description: z.string().trim().min(20).max(10000),
        responsibilities: stringListSchema.optional(),
        requirements: stringListSchema.optional(),
        requiredSkills: stringListSchema.optional(),
        preferredSkills: stringListSchema.optional(),
        experienceLevel: z.enum(EXPERIENCE_LEVELS),
        minimumExperience: z.number().finite().min(0).max(50).optional(),
        maximumExperience: z.number().finite().min(0).max(50).nullable().optional(),
        employmentType: z.enum(EMPLOYMENT_TYPES),
        workplaceType: z.enum(WORKPLACE_TYPES),
        location: z.string().trim().min(2).max(140),
        salaryRange: salaryRangeSchema.optional(),
        openings: z.number().int().min(1).max(1000).optional(),
        department: z.string().trim().max(100).optional(),
        applicationDeadline: optionalDeadlineSchema
    })
    .strict()
    .refine(
        (val) =>
            val.minimumExperience == null ||
            val.maximumExperience == null ||
            val.maximumExperience >= val.minimumExperience,
        { message: "maximumExperience must be greater than or equal to minimumExperience", path: ["maximumExperience"] }
    );

const updateJobSchema = z
    .object({
        title: z.string().trim().min(3).max(140).optional(),
        description: z.string().trim().min(20).max(10000).optional(),
        responsibilities: stringListSchema.optional(),
        requirements: stringListSchema.optional(),
        requiredSkills: stringListSchema.optional(),
        preferredSkills: stringListSchema.optional(),
        experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
        minimumExperience: z.number().finite().min(0).max(50).optional(),
        maximumExperience: z.number().finite().min(0).max(50).nullable().optional(),
        employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
        workplaceType: z.enum(WORKPLACE_TYPES).optional(),
        location: z.string().trim().min(2).max(140).optional(),
        salaryRange: salaryRangeSchema.optional(),
        openings: z.number().int().min(1).max(1000).optional(),
        department: z.string().trim().max(100).optional(),
        applicationDeadline: optionalDeadlineSchema
    })
    .strict()
    .refine(
        (val) => Object.values(val).some((v) => v !== undefined),
        "At least one field must be provided to update"
    )
    .refine(
        (val) =>
            val.minimumExperience == null ||
            val.maximumExperience == null ||
            val.maximumExperience >= val.minimumExperience,
        { message: "maximumExperience must be greater than or equal to minimumExperience", path: ["maximumExperience"] }
    );

const updateJobStatusSchema = z
    .object({
        status: z.enum(JOB_STATUSES)
    })
    .strict();

const listJobsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    keyword: z.string().trim().max(120).optional(),
    skills: z.string().trim().max(300).optional(),
    location: z.string().trim().max(120).optional(),
    employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
    workplaceType: z.enum(WORKPLACE_TYPES).optional(),
    experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
    department: z.string().trim().max(100).optional(),
    status: z.enum(JOB_STATUSES).optional(),
    sortBy: z.enum(["createdAt", "publishedAt", "title", "minimumExperience"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional()
});

module.exports = {
    jobIdParamSchema,
    createJobSchema,
    updateJobSchema,
    updateJobStatusSchema,
    listJobsQuerySchema
};
