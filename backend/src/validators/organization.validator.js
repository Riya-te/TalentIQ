const { z } = require("zod");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalUrl = z
    .string()
    .trim()
    .max(300)
    .refine((val) => val === "" || /^https?:\/\/.+/.test(val), "Must be a valid http(s) URL")
    .optional();

const objectIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, "Invalid ID format")
});

const updateOrganizationSchema = z
    .object({
        name: z.string().trim().min(2).max(120).optional(),
        companyEmail: z.email("Please provide a valid company email").trim().toLowerCase().optional(),
        website: optionalUrl,
        industry: z.string().trim().max(100).optional()
    })
    .strict()
    .refine(
        (data) => Object.values(data).some((val) => val !== undefined),
        "At least one organization field must be provided"
    );

const createInvitationSchema = z
    .object({
        email: z.email("Please provide a valid recruiter email").trim().toLowerCase()
    })
    .strict();

const updateMemberStatusSchema = z
    .object({
        status: z.enum(["active", "suspended", "inactive"])
    })
    .strict();

const updateMemberRoleSchema = z
    .object({
        role: z.enum(["admin", "recruiter"])
    })
    .strict();

module.exports = {
    objectIdParamSchema,
    updateOrganizationSchema,
    createInvitationSchema,
    updateMemberStatusSchema,
    updateMemberRoleSchema
};
