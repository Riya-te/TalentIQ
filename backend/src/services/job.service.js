const crypto = require("crypto");
const { Job } = require("../models/Job");
const { Application } = require("../models/Application");
const AppError = require("../utils/AppError");
const { scopeToOrganization, requireOrganizationId } = require("../utils/tenant");
const { parsePagination, escapeRegex } = require("../utils/pagination");

const ALLOWED_JOB_TRANSITIONS = {
    draft: ["published", "archived"],
    published: ["closed", "archived", "draft"],
    closed: ["published", "archived"],
    archived: ["draft"]
};

const ALLOWED_SORT_FIELDS = {
    createdAt: "createdAt",
    publishedAt: "publishedAt",
    title: "title",
    minimumExperience: "minimumExperience"
};

function buildJobSlug(title) {
    const base = String(title)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);
    const suffix = crypto.randomBytes(3).toString("hex");
    return `${base || "job"}-${suffix}`;
}

function normalizeStringArray(items) {
    if (!Array.isArray(items)) return undefined;
    const seen = new Set();
    const cleaned = [];
    for (const item of items) {
        const trimmed = String(item).trim();
        const key = trimmed.toLowerCase();
        if (trimmed && !seen.has(key)) {
            seen.add(key);
            cleaned.push(trimmed);
        }
    }
    return cleaned;
}

function parseDeadline(value) {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        throw AppError.badRequest("Invalid applicationDeadline date", undefined, "INVALID_DATE");
    }
    return parsed;
}

function buildFilterQuery(query = {}, { publicOnly = false } = {}) {
    const filter = {};

    if (publicOnly) {
        filter.status = "published";
        filter.$or = [
            { applicationDeadline: null },
            { applicationDeadline: { $gte: new Date() } }
        ];
    } else if (query.status) {
        filter.status = query.status;
    }

    if (query.employmentType) filter.employmentType = query.employmentType;
    if (query.workplaceType) filter.workplaceType = query.workplaceType;
    if (query.experienceLevel) filter.experienceLevel = query.experienceLevel;

    if (query.department) {
        filter.department = new RegExp(escapeRegex(query.department), "i");
    }

    if (query.location) {
        filter.location = new RegExp(escapeRegex(query.location), "i");
    }

    if (query.skills) {
        const skillTerms = String(query.skills)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 20);
        if (skillTerms.length > 0) {
            filter.requiredSkills = {
                $in: skillTerms.map((term) => new RegExp(`^${escapeRegex(term)}$`, "i"))
            };
        }
    }

    if (query.keyword) {
        const rx = new RegExp(escapeRegex(query.keyword), "i");
        const keywordCond = {
            $or: [
                { title: rx },
                { description: rx },
                { requiredSkills: rx },
                { preferredSkills: rx },
                { department: rx }
            ]
        };

        if (filter.$or) {
            filter.$and = [{ $or: filter.$or }, keywordCond];
            delete filter.$or;
        } else {
            filter.$or = keywordCond.$or;
        }
    }

    return filter;
}

function buildSort(query = {}, defaultField = "createdAt") {
    const field = ALLOWED_SORT_FIELDS[query.sortBy] || defaultField;
    const order = query.sortOrder === "asc" ? 1 : -1;
    return { [field]: order };
}

async function createJob(actor, data) {
    const organizationId = requireOrganizationId(actor);
    const deadline = parseDeadline(data.applicationDeadline);

    const job = await Job.create({
        title: data.title,
        slug: buildJobSlug(data.title),
        description: data.description,
        responsibilities: normalizeStringArray(data.responsibilities) || [],
        requirements: normalizeStringArray(data.requirements) || [],
        requiredSkills: normalizeStringArray(data.requiredSkills) || [],
        preferredSkills: normalizeStringArray(data.preferredSkills) || [],
        experienceLevel: data.experienceLevel,
        minimumExperience: data.minimumExperience ?? 0,
        maximumExperience: data.maximumExperience ?? null,
        employmentType: data.employmentType,
        workplaceType: data.workplaceType,
        location: data.location,
        salaryRange: data.salaryRange
            ? {
                  minimum: data.salaryRange.minimum ?? null,
                  maximum: data.salaryRange.maximum ?? null,
                  currency: data.salaryRange.currency || "USD"
              }
            : {},
        openings: data.openings ?? 1,
        department: data.department || "",
        status: "draft",
        applicationDeadline: deadline ?? null,
        organizationId,
        createdBy: actor._id,
        updatedBy: actor._id
    });

    return job;
}

async function listOrganizationJobs(actor, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = scopeToOrganization(actor, buildFilterQuery(query, { publicOnly: false }));
    const sort = buildSort(query, "createdAt");

    const [items, total] = await Promise.all([
        Job.find(filter).sort(sort).skip(skip).limit(limit),
        Job.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getOrganizationJobById(actor, jobId) {
    const job = await Job.findOne(scopeToOrganization(actor, { _id: jobId }));
    if (!job) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }
    return job;
}

async function updateJob(actor, jobId, data) {
    const existing = await Job.findOne(scopeToOrganization(actor, { _id: jobId }));
    if (!existing) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }

    const updates = { updatedBy: actor._id };
    const scalarFields = [
        "title",
        "description",
        "experienceLevel",
        "minimumExperience",
        "maximumExperience",
        "employmentType",
        "workplaceType",
        "location",
        "openings",
        "department"
    ];
    for (const field of scalarFields) {
        if (data[field] !== undefined) updates[field] = data[field];
    }

    for (const arrayField of ["responsibilities", "requirements", "requiredSkills", "preferredSkills"]) {
        if (data[arrayField] !== undefined) {
            updates[arrayField] = normalizeStringArray(data[arrayField]);
        }
    }

    if (data.salaryRange !== undefined) {
        const mergedSalary = {
            minimum: data.salaryRange.minimum !== undefined ? data.salaryRange.minimum : existing.salaryRange?.minimum ?? null,
            maximum: data.salaryRange.maximum !== undefined ? data.salaryRange.maximum : existing.salaryRange?.maximum ?? null,
            currency: data.salaryRange.currency !== undefined ? data.salaryRange.currency : existing.salaryRange?.currency || "USD"
        };
        if (mergedSalary.minimum != null && mergedSalary.maximum != null && mergedSalary.maximum < mergedSalary.minimum) {
            throw AppError.badRequest("salaryRange.maximum must be greater than or equal to minimum");
        }
        updates.salaryRange = mergedSalary;
    }

    const nextMinExp = updates.minimumExperience !== undefined ? updates.minimumExperience : existing.minimumExperience;
    const nextMaxExp = updates.maximumExperience !== undefined ? updates.maximumExperience : existing.maximumExperience;
    if (nextMinExp != null && nextMaxExp != null && nextMaxExp < nextMinExp) {
        throw AppError.badRequest("maximumExperience must be greater than or equal to minimumExperience");
    }

    if (data.applicationDeadline !== undefined) {
        updates.applicationDeadline = parseDeadline(data.applicationDeadline);
    }

    const updated = await Job.findOneAndUpdate(
        scopeToOrganization(actor, { _id: jobId }),
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );

    return updated;
}

async function updateJobStatus(actor, jobId, nextStatus) {
    const job = await Job.findOne(scopeToOrganization(actor, { _id: jobId }));
    if (!job) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }

    if (job.status === nextStatus) {
        return job;
    }

    const allowed = ALLOWED_JOB_TRANSITIONS[job.status] || [];
    if (!allowed.includes(nextStatus)) {
        throw AppError.badRequest(
            `Cannot transition job status from "${job.status}" to "${nextStatus}"`,
            undefined,
            "INVALID_STATUS_TRANSITION"
        );
    }

    const updates = {
        status: nextStatus,
        updatedBy: actor._id
    };
    if (nextStatus === "published" && !job.publishedAt) {
        updates.publishedAt = new Date();
    }

    const updated = await Job.findOneAndUpdate(
        scopeToOrganization(actor, { _id: jobId }),
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );

    return updated;
}

async function deleteJob(actor, jobId) {
    const job = await Job.findOne(scopeToOrganization(actor, { _id: jobId }));
    if (!job) {
        throw AppError.notFound("Job not found", "JOB_NOT_FOUND");
    }

    const applicationCount = await Application.countDocuments(
        scopeToOrganization(actor, { jobId: job._id })
    );
    if (applicationCount > 0) {
        throw AppError.conflict(
            "Cannot delete a job that already has applications. Close or archive the job instead.",
            "JOB_HAS_APPLICATIONS"
        );
    }

    await Job.deleteOne(scopeToOrganization(actor, { _id: job._id }));
    return { deleted: true, id: job._id };
}

async function listPublicJobs(query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = buildFilterQuery(query, { publicOnly: true });
    const sort = buildSort(query, "publishedAt");

    const [items, total] = await Promise.all([
        Job.find(filter)
            .populate("organizationId", "name slug website industry")
            .sort(sort)
            .skip(skip)
            .limit(limit),
        Job.countDocuments(filter)
    ]);

    return { items, page, limit, total };
}

async function getPublicJobById(jobId) {
    const job = await Job.findOne({ _id: jobId, status: "published" }).populate(
        "organizationId",
        "name slug website industry"
    );

    if (!job) {
        throw AppError.notFound("Published job not found", "JOB_NOT_FOUND");
    }

    return job;
}

module.exports = {
    ALLOWED_JOB_TRANSITIONS,
    createJob,
    listOrganizationJobs,
    getOrganizationJobById,
    updateJob,
    updateJobStatus,
    deleteJob,
    listPublicJobs,
    getPublicJobById
};
