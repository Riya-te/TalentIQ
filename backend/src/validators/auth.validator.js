const { z } = require("zod");

const passwordPolicy = z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters")
    .regex(/[a-z]/, "Password must include at least one lowercase letter")
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/\d/, "Password must include at least one number");

const optionalUrl = z
    .string()
    .trim()
    .max(300)
    .refine((val) => val === "" || /^https?:\/\/.+/.test(val), "Must be a valid http(s) URL")
    .optional();

const profileSchema = z
    .object({
        phone: z.string().trim().max(30).optional(),
        location: z.string().trim().max(120).optional(),
        headline: z.string().trim().max(160).optional(),
        bio: z.string().trim().max(1000).optional(),
        linkedinUrl: optionalUrl,
        avatarUrl: optionalUrl
    })
    .strict();

// .strict() rejects role, organizationId, status, tokenVersion, or any privilege-escalation field
const candidateRegisterSchema = z
    .object({
        fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
        email: z.email("Please provide a valid email address").trim().toLowerCase(),
        password: passwordPolicy,
        profile: profileSchema.optional()
    })
    .strict();

const recruiterRegisterSchema = z
    .object({
        fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
        email: z.email("Please provide a valid email address").trim().toLowerCase(),
        password: passwordPolicy,
        profile: profileSchema.optional(),
        organization: z
            .object({
                name: z.string().trim().min(2, "Organization name must be at least 2 characters").max(120),
                companyEmail: z.email("Please provide a valid company email").trim().toLowerCase(),
                website: optionalUrl,
                industry: z.string().trim().max(100).optional()
            })
            .strict()
    })
    .strict();

const acceptInvitationSchema = z
    .object({
        token: z.string().trim().min(16, "Invalid invitation token"),
        fullName: z.string().trim().min(2).max(100),
        password: passwordPolicy,
        profile: profileSchema.optional()
    })
    .strict();

const loginSchema = z
    .object({
        email: z.email("Please provide a valid email address").trim().toLowerCase(),
        password: z.string().min(1, "Password is required")
    })
    .strict();

const refreshSchema = z
    .object({
        refreshToken: z.string().trim().min(1).optional()
    })
    .strict();

const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, "Current password is required"),
        newPassword: passwordPolicy
    })
    .strict()
    .refine((data) => data.currentPassword !== data.newPassword, {
        message: "New password must be different from current password",
        path: ["newPassword"]
    });

const updateProfileSchema = z
    .object({
        fullName: z.string().trim().min(2).max(100).optional(),
        profile: profileSchema.optional()
    })
    .strict()
    .refine((data) => data.fullName !== undefined || data.profile !== undefined, {
        message: "At least one field must be provided to update"
    });

module.exports = {
    candidateRegisterSchema,
    recruiterRegisterSchema,
    acceptInvitationSchema,
    loginSchema,
    refreshSchema,
    changePasswordSchema,
    updateProfileSchema
};
