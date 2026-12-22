const { z } = require("zod");
const { STUDY_TOPIC_STATUSES } = require("../models/StudyPlanner");

const objectIdString = z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid study topic identifier");

const optionalDateSchema = z
    .union([z.string().trim(), z.null()])
    .optional()
    .transform((value, ctx) => {
        if (value === undefined) return undefined;
        if (value === null || value === "") return null;

        // Parse YYYY-MM-DD consistently at UTC noon to avoid timezone day-shift bugs
        const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
            ? `${value}T12:00:00.000Z`
            : value;
        const parsed = new Date(normalized);
        if (Number.isNaN(parsed.getTime())) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Revision date must be a valid date (e.g. YYYY-MM-DD)"
            });
            return z.NEVER;
        }
        return parsed;
    });

const createTopicSchema = z
    .object({
        subject: z
            .string()
            .trim()
            .min(1, "Subject is required")
            .max(80, "Subject must be 80 characters or fewer"),
        topic: z
            .string()
            .trim()
            .min(1, "Topic name is required")
            .max(160, "Topic must be 160 characters or fewer"),
        status: z.enum(STUDY_TOPIC_STATUSES).default("not_started"),
        revisionDate: optionalDateSchema,
        notes: z.string().trim().max(500, "Notes must be 500 characters or fewer").optional()
    })
    .strict();

const updateTopicSchema = z
    .object({
        subject: z
            .string()
            .trim()
            .min(1, "Subject cannot be empty")
            .max(80, "Subject must be 80 characters or fewer")
            .optional(),
        topic: z
            .string()
            .trim()
            .min(1, "Topic cannot be empty")
            .max(160, "Topic must be 160 characters or fewer")
            .optional(),
        status: z.enum(STUDY_TOPIC_STATUSES).optional(),
        revisionDate: optionalDateSchema,
        notes: z.string().trim().max(500, "Notes must be 500 characters or fewer").optional()
    })
    .strict()
    .refine(
        (data) =>
            data.subject !== undefined ||
            data.topic !== undefined ||
            data.status !== undefined ||
            data.revisionDate !== undefined ||
            data.notes !== undefined,
        { message: "Provide at least one field to update" }
    );

const topicIdParamSchema = z.object({
    topicId: objectIdString
});

const listTopicsQuerySchema = z.object({
    status: z.enum(STUDY_TOPIC_STATUSES).optional(),
    subject: z.string().trim().min(1).max(80).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional()
});

module.exports = {
    createTopicSchema,
    updateTopicSchema,
    topicIdParamSchema,
    listTopicsQuerySchema
};
