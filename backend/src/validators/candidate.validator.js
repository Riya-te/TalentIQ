const { z } = require("zod");

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalUrl = z
    .string()
    .trim()
    .max(300)
    .refine((val) => val === "" || /^https?:\/\/.+/.test(val), "Must be a valid http(s) URL")
    .optional();

const optionalDate = z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .nullable()
    .optional();

const candidateIdParamSchema = z.object({
    candidateId: z.string().regex(objectIdRegex, "Invalid candidate ID format")
});

const resumeIdParamSchema = z.object({
    resumeId: z.string().regex(objectIdRegex, "Invalid resume ID format")
});

const educationItemSchema = z
    .object({
        institution: z.string().trim().min(1).max(160),
        degree: z.string().trim().min(1).max(120),
        fieldOfStudy: z.string().trim().max(120).optional(),
        startDate: optionalDate,
        endDate: optionalDate,
        grade: z.string().trim().max(40).optional()
    })
    .strict();

const workExperienceItemSchema = z
    .object({
        company: z.string().trim().min(1).max(160),
        title: z.string().trim().min(1).max(140),
        location: z.string().trim().max(140).optional(),
        startDate: optionalDate,
        endDate: optionalDate,
        isCurrent: z.boolean().optional(),
        description: z.string().trim().max(2000).optional()
    })
    .strict();

const projectItemSchema = z
    .object({
        name: z.string().trim().min(1).max(140),
        description: z.string().trim().max(1500).optional(),
        technologies: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
        url: optionalUrl
    })
    .strict();

const certificationItemSchema = z
    .object({
        name: z.string().trim().min(1).max(160),
        issuer: z.string().trim().max(140).optional(),
        issuedAt: optionalDate,
        credentialUrl: optionalUrl
    })
    .strict();

// .strict() rejects userId, role, organizationId, resumeId, profileCompletionPercentage
const updateCandidateProfileSchema = z
    .object({
        fullName: z.string().trim().min(2).max(100).optional(),
        phone: z.string().trim().max(30).optional(),
        headline: z.string().trim().max(160).optional(),
        professionalSummary: z.string().trim().max(3000).optional(),
        location: z.string().trim().max(140).optional(),
        skills: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
        education: z.array(educationItemSchema).max(20).optional(),
        workExperience: z.array(workExperienceItemSchema).max(30).optional(),
        projects: z.array(projectItemSchema).max(30).optional(),
        certifications: z.array(certificationItemSchema).max(30).optional(),
        portfolioUrl: optionalUrl,
        linkedInUrl: optionalUrl,
        githubUrl: optionalUrl
    })
    .strict()
    .refine(
        (val) => Object.values(val).some((v) => v !== undefined),
        "At least one profile field must be provided"
    );

module.exports = {
    candidateIdParamSchema,
    resumeIdParamSchema,
    updateCandidateProfileSchema
};
