const { z } = require("zod");
const { ROADMAP_STATUSES } = require("../models/LearningRoadmap");

const objectIdString = z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier format");

const parseResumeBodySchema = z
    .object({
        resumeId: objectIdString.optional(),
        forceOcr: z.boolean().optional()
    })
    .strict();

const analyzeSkillGapSchema = z
    .object({
        resumeId: objectIdString.optional(),
        targetRoleKey: z.string().trim().min(2).max(80).optional(),
        jobId: objectIdString.optional(),
        customRole: z
            .object({
                title: z.string().trim().min(2).max(120),
                requiredSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
                preferredSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([])
            })
            .strict()
            .optional(),
        includeProfileSkills: z.boolean().default(true)
    })
    .strict()
    .superRefine((data, ctx) => {
        const provided = [data.targetRoleKey, data.jobId, data.customRole].filter(Boolean).length;
        if (provided !== 1) {
            ctx.addIssue({
                code: "custom",
                path: ["targetRoleKey"],
                message: "Specify exactly one of targetRoleKey, jobId, or customRole."
            });
        }
    });

const analysisIdParamSchema = z.object({
    analysisId: objectIdString
});

const listAnalysesQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(30).optional()
});

const youtubeSearchQuerySchema = z.object({
    skill: z.string().trim().min(1, "skill query parameter is required").max(60),
    level: z.enum(["beginner", "intermediate", "all"]).default("beginner"),
    maxResults: z.coerce.number().int().min(1).max(6).default(4)
});

const createRoadmapSchema = z
    .object({
        analysisId: objectIdString,
        level: z.enum(["beginner", "intermediate", "all"]).default("beginner"),
        maxVideosPerSkill: z.coerce.number().int().min(1).max(4).default(3)
    })
    .strict();

const roadmapIdParamSchema = z.object({
    roadmapId: objectIdString
});

const roadmapItemParamSchema = z.object({
    roadmapId: objectIdString,
    itemId: objectIdString
});

const updateRoadmapItemSchema = z
    .object({
        status: z.enum(ROADMAP_STATUSES).optional(),
        notes: z.string().trim().max(500).optional()
    })
    .strict()
    .refine(
        (data) => data.status !== undefined || data.notes !== undefined,
        "Provide status or notes to update."
    );

module.exports = {
    parseResumeBodySchema,
    analyzeSkillGapSchema,
    analysisIdParamSchema,
    listAnalysesQuerySchema,
    youtubeSearchQuerySchema,
    createRoadmapSchema,
    roadmapIdParamSchema,
    roadmapItemParamSchema,
    updateRoadmapItemSchema
};
