const os = require("os");
const fs = require("fs/promises");
const path = require("path");

const mockUploadDir = path.join(os.tmpdir(), `talentiq-phase3-test-${Date.now()}`);
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.STORAGE_PROVIDER = "local";
process.env.UPLOAD_DIR = mockUploadDir;
process.env.MAX_UPLOAD_MB = "1";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    jobs: new Map(),
    profiles: new Map(),
    resumes: new Map(),
    applications: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSameVal(a, b) {
    if (a === b) return true;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return String(a) === String(b);
}

function mockGetPath(obj, dotPath) {
    return dotPath.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function mockMatchesQuery(doc, query = {}) {
    if (!query || typeof query !== "object") return true;
    return Object.entries(query).every(([key, cond]) => {
        if (key === "$and") {
            return cond.every((sub) => mockMatchesQuery(doc, sub));
        }
        if (key === "$or") {
            return cond.some((sub) => mockMatchesQuery(doc, sub));
        }

        const val = mockGetPath(doc, key);

        if (cond instanceof RegExp) {
            if (Array.isArray(val)) return val.some((item) => cond.test(String(item)));
            return cond.test(String(val ?? ""));
        }

        if (
            cond &&
            typeof cond === "object" &&
            !(cond instanceof mockMongoose.Types.ObjectId) &&
            !(cond instanceof Date)
        ) {
            if ("$in" in cond) {
                return cond.$in.some((candidate) => {
                    if (candidate instanceof RegExp) {
                        if (Array.isArray(val)) return val.some((item) => candidate.test(String(item)));
                        return candidate.test(String(val ?? ""));
                    }
                    if (Array.isArray(val)) return val.some((item) => mockSameVal(item, candidate));
                    return mockSameVal(val, candidate);
                });
            }
            if ("$gte" in cond) {
                if (val == null) return false;
                return new Date(val).getTime() >= new Date(cond.$gte).getTime();
            }
            if ("$gt" in cond) {
                if (val == null) return false;
                return new Date(val).getTime() > new Date(cond.$gt).getTime();
            }
        }

        return mockSameVal(val, cond);
    });
}

function mockPopulateField(target, fieldPath, selectFields) {
    const val = target[fieldPath];
    if (!val) return;
    let sourceMap = null;
    let defaultHidden = [];
    if (fieldPath === "organizationId") sourceMap = mockStore.orgs;
    else if (fieldPath === "candidateId") {
        sourceMap = mockStore.users;
        defaultHidden = ["passwordHash", "tokenVersion"];
    } else if (fieldPath === "jobId") sourceMap = mockStore.jobs;
    else if (fieldPath === "resumeId") {
        sourceMap = mockStore.resumes;
        defaultHidden = ["storageKey", "checksumSha256"];
    }
    if (!sourceMap) return;

    const found = sourceMap.get(String(val));
    if (!found) return;

    const picked = {};
    if (typeof selectFields === "string" && selectFields.trim()) {
        picked._id = found._id;
        for (const f of selectFields.split(/\s+/)) {
            if (f && !defaultHidden.includes(f) && found[f] !== undefined) picked[f] = found[f];
        }
    } else {
        for (const [k, v] of Object.entries(found)) {
            if (!defaultHidden.includes(k)) picked[k] = v;
        }
    }
    target[fieldPath] = picked;
}

function mockWrapDoc(map, raw, hiddenFields = [], populated = []) {
    const doc = {};
    for (const [k, v] of Object.entries(raw)) {
        doc[k] = Array.isArray(v) ? v.map((i) => (i && typeof i === "object" ? { ...i } : i)) : v;
    }

    const applyPopulate = (target) => {
        for (const [fieldPath, selectFields] of populated) {
            mockPopulateField(target, fieldPath, selectFields);
        }
    };

    doc.populate = jest.fn(async function populate(fieldPath, selectFields) {
        mockPopulateField(doc, fieldPath, selectFields);
        return doc;
    });

    doc.save = jest.fn(async function save() {
        const existing = map.get(String(doc._id)) || {};
        const next = { ...existing };
        for (const [k, v] of Object.entries(doc)) {
            if (typeof v === "function") continue;
            // Preserve raw ObjectId refs when populated
            if (v && typeof v === "object" && v._id && (k === "resumeId" || k === "jobId" || k === "candidateId" || k === "organizationId")) {
                next[k] = v._id;
            } else {
                next[k] = v;
            }
        }
        next.updatedAt = new Date();
        map.set(String(doc._id), next);
        return mockWrapDoc(map, next, hiddenFields, populated);
    });

    doc.toJSON = function toJSON() {
        const copy = {};
        for (const [k, v] of Object.entries(doc)) {
            if (typeof v === "function") continue;
            if (hiddenFields.includes(k)) continue;
            copy[k] = v;
        }
        applyPopulate(copy);
        return copy;
    };

    applyPopulate(doc);
    return doc;
}

function mockMakeQuery(result, map, defaultHidden = []) {
    const hidden = new Set(defaultHidden);
    const populated = [];
    let sortSpec = null;
    let skipCount = 0;
    let limitCount = null;

    const q = {
        select(fields) {
            if (typeof fields === "string") {
                for (const token of fields.split(/\s+/)) {
                    if (token.startsWith("+")) {
                        hidden.delete(token.slice(1));
                    }
                }
            }
            return q;
        },
        populate(fieldPath, selectFields) {
            populated.push([fieldPath, selectFields]);
            return q;
        },
        sort(spec) {
            sortSpec = spec;
            return q;
        },
        skip(n) {
            skipCount = n;
            return q;
        },
        limit(n) {
            limitCount = n;
            return q;
        },
        session() {
            return q;
        },
        then(onFulfilled, onRejected) {
            const resolve = () => {
                if (result === null || result === undefined) return null;
                if (Array.isArray(result)) {
                    let list = [...result];
                    if (sortSpec) {
                        const [[field, dir]] = Object.entries(sortSpec);
                        list.sort((a, b) => {
                            const av = a[field] ?? "";
                            const bv = b[field] ?? "";
                            if (av instanceof Date || bv instanceof Date) {
                                return (new Date(av).getTime() - new Date(bv).getTime()) * dir;
                            }
                            if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
                            return String(av).localeCompare(String(bv)) * dir;
                        });
                    }
                    if (skipCount > 0) list = list.slice(skipCount);
                    if (limitCount != null) list = list.slice(0, limitCount);
                    return list.map((item) => mockWrapDoc(map, item, [...hidden], populated));
                }
                return mockWrapDoc(map, result, [...hidden], populated);
            };
            return Promise.resolve(resolve()).then(onFulfilled, onRejected);
        }
    };
    return q;
}

function mockCreateRecord(map, data, defaults = {}, hidden = []) {
    const _id = data._id || mockNewOid();
    const record = {
        ...defaults,
        ...data,
        _id,
        createdAt: data.createdAt || new Date(),
        updatedAt: new Date()
    };
    map.set(String(_id), record);
    return mockWrapDoc(map, record, hidden);
}

jest.mock("../src/middleware/rateLimiter", () => ({
    createLimiter: () => (_req, _res, next) => next(),
    createApiLimiter: () => (_req, _res, next) => next(),
    createAuthLimiter: () => (_req, _res, next) => next()
}));

jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    Organization: {
        findById: jest.fn((id) => mockMakeQuery(mockStore.orgs.get(String(id)) || null, mockStore.orgs, []))
    }
}));

jest.mock("../src/models/Notification", () => ({
    ...jest.requireActual("../src/models/Notification"),
    Notification: {
        create: jest.fn(async (data) => ({ _id: mockNewOid(), ...data, toJSON: () => data }))
    }
}));

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: {
        findById: jest.fn((id) =>
            mockMakeQuery(mockStore.users.get(String(id)) || null, mockStore.users, ["passwordHash", "tokenVersion"])
        )
    }
}));

jest.mock("../src/models/Job", () => ({
    JOB_STATUSES: ["draft", "published", "closed", "archived"],
    EMPLOYMENT_TYPES: ["full_time", "part_time", "contract", "internship", "temporary"],
    WORKPLACE_TYPES: ["onsite", "remote", "hybrid"],
    EXPERIENCE_LEVELS: ["entry", "mid", "senior", "lead", "executive"],
    Job: {
        create: jest.fn(async (data) =>
            mockCreateRecord(mockStore.jobs, data, {
                status: "draft",
                responsibilities: [],
                requirements: [],
                requiredSkills: [],
                preferredSkills: [],
                minimumExperience: 0,
                maximumExperience: null,
                openings: 1,
                department: "",
                applicationDeadline: null,
                publishedAt: null
            })
        ),
        find: jest.fn((q) =>
            mockMakeQuery([...mockStore.jobs.values()].filter((d) => mockMatchesQuery(d, q)), mockStore.jobs)
        ),
        findOne: jest.fn((q) =>
            mockMakeQuery([...mockStore.jobs.values()].find((d) => mockMatchesQuery(d, q)) || null, mockStore.jobs)
        ),
        findById: jest.fn((id) => mockMakeQuery(mockStore.jobs.get(String(id)) || null, mockStore.jobs)),
        findById: jest.fn((id) => mockMakeQuery(mockStore.jobs.get(String(id)) || null, mockStore.jobs)),
        countDocuments: jest.fn(async (q) => [...mockStore.jobs.values()].filter((d) => mockMatchesQuery(d, q)).length),
        findOneAndUpdate: jest.fn((q, update) => {
            const doc = [...mockStore.jobs.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return mockMakeQuery(null, mockStore.jobs);
            const next = { ...doc, ...(update.$set || {}), updatedAt: new Date() };
            mockStore.jobs.set(String(doc._id), next);
            return mockMakeQuery(next, mockStore.jobs);
        }),
        deleteOne: jest.fn(async (q) => {
            const doc = [...mockStore.jobs.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return { deletedCount: 0 };
            mockStore.jobs.delete(String(doc._id));
            return { deletedCount: 1 };
        })
    }
}));

jest.mock("../src/models/Resume", () => ({
    STORAGE_PROVIDERS: ["local", "s3"],
    ALLOWED_RESUME_MIME_TYPES: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ],
    Resume: {
        create: jest.fn(async (data) =>
            mockCreateRecord(mockStore.resumes, data, { isCurrent: true }, ["storageKey", "checksumSha256"])
        ),
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.resumes.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.resumes,
                ["storageKey", "checksumSha256"]
            )
        ),
        findById: jest.fn((id) =>
            mockMakeQuery(mockStore.resumes.get(String(id)) || null, mockStore.resumes, ["storageKey", "checksumSha256"])
        ),
        updateMany: jest.fn(async (q, update) => {
            for (const [id, doc] of mockStore.resumes.entries()) {
                if (mockMatchesQuery(doc, q)) {
                    mockStore.resumes.set(id, { ...doc, ...(update.$set || {}) });
                }
            }
            return { modifiedCount: 1 };
        }),
        deleteOne: jest.fn(async (q) => {
            const doc = [...mockStore.resumes.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return { deletedCount: 0 };
            mockStore.resumes.delete(String(doc._id));
            return { deletedCount: 1 };
        })
    }
}));

jest.mock("../src/models/CandidateProfile", () => {
    const actual = jest.requireActual("../src/models/CandidateProfile");
    function MockCandidateProfile(data) {
        return mockWrapDoc(mockStore.profiles, {
            _id: mockNewOid(),
            fullName: "",
            phone: "",
            headline: "",
            professionalSummary: "",
            location: "",
            skills: [],
            education: [],
            workExperience: [],
            projects: [],
            certifications: [],
            portfolioUrl: "",
            linkedInUrl: "",
            githubUrl: "",
            resumeId: null,
            profileCompletionPercentage: 0,
            ...data
        });
    }
    MockCandidateProfile.findOne = jest.fn((q) =>
        mockMakeQuery([...mockStore.profiles.values()].find((d) => mockMatchesQuery(d, q)) || null, mockStore.profiles)
    );
    MockCandidateProfile.findById = jest.fn((id) =>
        mockMakeQuery(mockStore.profiles.get(String(id)) || null, mockStore.profiles)
    );
    MockCandidateProfile.create = jest.fn(async (data) =>
        mockCreateRecord(mockStore.profiles, data, {
            fullName: "",
            phone: "",
            headline: "",
            professionalSummary: "",
            location: "",
            skills: [],
            education: [],
            workExperience: [],
            projects: [],
            certifications: [],
            portfolioUrl: "",
            linkedInUrl: "",
            githubUrl: "",
            resumeId: null,
            profileCompletionPercentage: 0
        })
    );
    return {
        CandidateProfile: MockCandidateProfile,
        calculateProfileCompletion: actual.calculateProfileCompletion
    };
});

jest.mock("../src/models/Application", () => ({
    APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "rejected", "interview", "hired", "withdrawn"],
    ACTIVE_APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "interview", "hired", "rejected"],
    Application: {
        create: jest.fn(async (input) => {
            const createOne = (d) =>
                mockCreateRecord(
                    mockStore.applications,
                    d,
                    {
                        resumeId: null,
                        coverLetter: "",
                        status: "submitted",
                        recruiterNotes: "",
                        statusHistory: [],
                        appliedAt: new Date()
                    },
                    ["recruiterNotes"]
                );
            if (Array.isArray(input)) return input.map(createOne);
            return createOne(input);
        }),
        find: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.applications.values()].filter((d) => mockMatchesQuery(d, q)),
                mockStore.applications,
                ["recruiterNotes"]
            )
        ),
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.applications.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.applications,
                ["recruiterNotes"]
            )
        ),
        countDocuments: jest.fn(async (q) =>
            [...mockStore.applications.values()].filter((d) => mockMatchesQuery(d, q)).length
        ),
        findOneAndUpdate: jest.fn((q, update) => {
            const doc = [...mockStore.applications.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return mockMakeQuery(null, mockStore.applications, ["recruiterNotes"]);
            const next = { ...doc, ...(update.$set || {}), updatedAt: new Date() };
            mockStore.applications.set(String(doc._id), next);
            return mockMakeQuery(next, mockStore.applications, ["recruiterNotes"]);
        })
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const LocalStorageProvider = require("../src/storage/LocalStorageProvider");
const { resetStorageProvider } = require("../src/services/storage.service");

const VALID_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
const VALID_DOCX = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
    Buffer.from("[Content_Types].xml word/document.xml sample resume text")
]);
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function seedActors() {
    const orgA = { _id: mockNewOid(), name: "Acme Corp", slug: "acme-corp", status: "active", website: "https://acme.test", industry: "Software" };
    const orgB = { _id: mockNewOid(), name: "Beta Labs", slug: "beta-labs", status: "active", website: "https://beta.test", industry: "AI" };
    mockStore.orgs.set(String(orgA._id), orgA);
    mockStore.orgs.set(String(orgB._id), orgB);

    const recA = { _id: mockNewOid(), fullName: "Recruiter A", email: "reca@acme.test", role: "recruiter", organizationId: orgA._id, status: "active", tokenVersion: 0 };
    const adminA = { _id: mockNewOid(), fullName: "Admin A", email: "admina@acme.test", role: "admin", organizationId: orgA._id, status: "active", tokenVersion: 0 };
    const recB = { _id: mockNewOid(), fullName: "Recruiter B", email: "recb@beta.test", role: "recruiter", organizationId: orgB._id, status: "active", tokenVersion: 0 };
    const candA = { _id: mockNewOid(), fullName: "Candidate A", email: "canda@example.com", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };
    const candB = { _id: mockNewOid(), fullName: "Candidate B", email: "candb@example.com", role: "candidate", organizationId: null, status: "active", tokenVersion: 0 };

    for (const u of [recA, adminA, recB, candA, candB]) {
        mockStore.users.set(String(u._id), u);
    }

    return {
        orgA,
        orgB,
        recA,
        adminA,
        recB,
        candA,
        candB,
        tokens: {
            recA: signAccessToken(recA),
            adminA: signAccessToken(adminA),
            recB: signAccessToken(recB),
            candA: signAccessToken(candA),
            candB: signAccessToken(candB)
        }
    };
}

function validJobPayload(overrides = {}) {
    return {
        title: "Senior Node.js Backend Engineer",
        description: "Build scalable recruitment APIs, secure microservices, and MongoDB data pipelines for TalentIQ.",
        requiredSkills: ["Node.js", "Express", "MongoDB"],
        preferredSkills: ["Docker", "FastAPI"],
        experienceLevel: "senior",
        minimumExperience: 4,
        maximumExperience: 8,
        employmentType: "full_time",
        workplaceType: "remote",
        location: "Bengaluru, India",
        salaryRange: { minimum: 120000, maximum: 160000, currency: "USD" },
        openings: 2,
        department: "Engineering",
        ...overrides
    };
}

describe("Phase 3: Jobs, Candidate Profiles, Resumes & Applications", () => {
    let actors;
    const mockSession = {
        withTransaction: jest.fn(async (fn) => fn()),
        endSession: jest.fn(async () => {})
    };

    beforeEach(() => {
        for (const m of Object.values(mockStore)) m.clear();
        resetStorageProvider();
        actors = seedActors();
        jest.spyOn(mockMongoose, "startSession").mockResolvedValue(mockSession);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    afterAll(async () => {
        await fs.rm(mockUploadDir, { recursive: true, force: true });
    });

    describe("Jobs Module", () => {
        test("recruiter creates job, candidate blocked, orgId injection rejected", async () => {
            const candAttempt = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send(validJobPayload());
            expect(candAttempt.status).toBe(403);

            const injectAttempt = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload({ organizationId: String(actors.orgB._id) }));
            expect(injectAttempt.status).toBe(400);

            const created = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            expect(created.status).toBe(201);
            expect(created.body.data.job.status).toBe("draft");
            expect(String(created.body.data.job.organizationId)).toBe(String(actors.orgA._id));
        });

        test("recruiter updates own org job and cannot access/update another org job", async () => {
            const created = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            const jobId = created.body.data.job._id;

            const updated = await request(app)
                .patch(`/api/v1/jobs/${jobId}`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ title: "Staff Backend Engineer" });
            expect(updated.status).toBe(200);
            expect(updated.body.data.job.title).toBe("Staff Backend Engineer");

            const crossGet = await request(app)
                .get(`/api/v1/jobs/${jobId}`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(crossGet.status).toBe(404);

            const crossPatch = await request(app)
                .patch(`/api/v1/jobs/${jobId}`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`)
                .send({ title: "Hacked Title" });
            expect(crossPatch.status).toBe(404);
        });

        test("public browsing hides draft jobs and supports search, filtering, and pagination", async () => {
            const draftRes = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload({ title: "Secret Draft Role" }));
            const pubRes = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload({ title: "Python ML Platform Engineer", requiredSkills: ["Python", "FastAPI"], location: "Remote India", experienceLevel: "mid" }));

            const pubJobId = pubRes.body.data.job._id;
            const publish = await request(app)
                .patch(`/api/v1/jobs/${pubJobId}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "published" });
            expect(publish.status).toBe(200);

            const draftPublic = await request(app).get(`/api/v1/jobs/${draftRes.body.data.job._id}/public`);
            expect(draftPublic.status).toBe(404);

            // Even passing ?status=draft on public route must only return published jobs
            const listAll = await request(app).get("/api/v1/jobs?status=draft");
            expect(listAll.status).toBe(200);
            expect(listAll.body.data).toHaveLength(1);
            expect(listAll.body.data[0].title).toBe("Python ML Platform Engineer");
            expect(listAll.body.meta.total).toBe(1);

            const search = await request(app).get("/api/v1/jobs/search?keyword=FastAPI&skills=Python&experienceLevel=mid&page=1&limit=10");
            expect(search.status).toBe(200);
            expect(search.body.data).toHaveLength(1);

            const noMatch = await request(app).get("/api/v1/jobs/search?keyword=Cobol");
            expect(noMatch.status).toBe(200);
            expect(noMatch.body.data).toHaveLength(0);
        });

        test("job deletion succeeds when empty and fails with 409 when applications exist", async () => {
            const jobA = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            const jobAId = jobA.body.data.job._id;

            const delOk = await request(app)
                .delete(`/api/v1/jobs/${jobAId}`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(delOk.status).toBe(200);

            const jobB = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            const jobBId = jobB.body.data.job._id;
            await request(app)
                .patch(`/api/v1/jobs/${jobBId}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "published" });

            await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobBId });

            const delBlocked = await request(app)
                .delete(`/api/v1/jobs/${jobBId}`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(delBlocked.status).toBe(409);
            expect(delBlocked.body.error.code).toBe("JOB_HAS_APPLICATIONS");
        });
    });

    describe("Candidate Profiles Module", () => {
        test("candidate updates own profile, computes completion %, and blocks protected fields", async () => {
            const bad = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ role: "admin" });
            expect(bad.status).toBe(400);

            const badUserId = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ userId: String(actors.candB._id) });
            expect(badUserId.status).toBe(400);

            const updated = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({
                    fullName: "Ada Lovelace",
                    headline: "Backend Engineer",
                    location: "Bengaluru",
                    skills: ["Node.js", "MongoDB", "node.js"]
                });
            expect(updated.status).toBe(200);
            expect(updated.body.data.profile.skills).toEqual(["Node.js", "MongoDB"]);
            expect(updated.body.data.profile.profileCompletionPercentage).toBeGreaterThan(0);

            // Candidate B cannot read Candidate A's profile route
            const crossCand = await request(app)
                .get(`/api/v1/candidates/${updated.body.data.profile._id}`)
                .set("Authorization", `Bearer ${actors.tokens.candB}`);
            expect(crossCand.status).toBe(403);
        });

        test("recruiter can only view candidate profile after candidate applies to recruiter's org", async () => {
            const profRes = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ headline: "Full-Stack Developer", skills: ["React", "Node.js"] });
            const profileId = profRes.body.data.profile._id;

            // Before applying, Org A recruiter gets 404
            const beforeApply = await request(app)
                .get(`/api/v1/candidates/${profileId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(beforeApply.status).toBe(404);

            // Publish job in Org A & Candidate A applies
            const jobRes = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            await request(app)
                .patch(`/api/v1/jobs/${jobRes.body.data.job._id}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "published" });
            await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobRes.body.data.job._id });

            // Org A recruiter now allowed; Org B recruiter still denied (404)
            const orgAAfter = await request(app)
                .get(`/api/v1/candidates/${profileId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(orgAAfter.status).toBe(200);
            expect(orgAAfter.body.data.profile.headline).toBe("Full-Stack Developer");

            const orgBAfter = await request(app)
                .get(`/api/v1/candidates/${profileId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(orgBAfter.status).toBe(404);
        });
    });

    describe("Modular Resume Storage & Security", () => {
        test("validates PDF and DOCX uploads, rejects invalid signatures and oversized files", async () => {
            const pdfRes = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "my_resume.pdf", contentType: "application/pdf" });
            expect(pdfRes.status).toBe(201);
            expect(pdfRes.body.data.resume.storageProvider).toBe("local");
            expect(pdfRes.body.data.resume.storageKey).toBeUndefined();
            expect(pdfRes.body.data.resume.checksumSha256).toBeUndefined();

            const docxRes = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_DOCX, { filename: "resume.docx", contentType: DOCX_MIME });
            expect(docxRes.status).toBe(201);
            expect(docxRes.body.data.resume.mimeType).toBe(DOCX_MIME);

            // Fake PDF content signature rejected
            const fakePdf = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", Buffer.from("not really a pdf"), { filename: "fake.pdf", contentType: "application/pdf" });
            expect(fakePdf.status).toBe(400);
            expect(fakePdf.body.error.code).toBe("INVALID_FILE_SIGNATURE");

            // Disallowed extension rejected
            const exeRes = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", Buffer.from("MZ..."), { filename: "malware.exe", contentType: "application/octet-stream" });
            expect(exeRes.status).toBe(400);

            // Oversized (> 1 MB test limit) rejected
            const bigPdf = Buffer.concat([VALID_PDF, Buffer.alloc(1.2 * 1024 * 1024)]);
            const tooBig = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", bigPdf, { filename: "huge.pdf", contentType: "application/pdf" });
            expect(tooBig.status).toBe(400);
            expect(tooBig.body.error.code).toBe("FILE_TOO_LARGE");
        });

        test("LocalStorageProvider blocks path traversal attempts", () => {
            const provider = new LocalStorageProvider(mockUploadDir);
            expect(() => provider.resolveSafePath("../secret.pdf")).toThrow(/Invalid storage key/);
            expect(() => provider.resolveSafePath("resumes/../../secret.pdf")).toThrow(/Invalid storage key/);
            expect(() => provider.resolveSafePath("resumes\\..\\secret.pdf")).toThrow(/Invalid storage key/);
            expect(() => provider.resolveSafePath("/etc/passwd")).toThrow(/Invalid storage key/);
            expect(() => provider.resolveSafePath("resumes/file\0.pdf")).toThrow(/Invalid storage key/);
        });

        test("resume download authorization, safe deletion, and in-use protection", async () => {
            const upload1 = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "../../evil.pdf", contentType: "application/pdf" });
            const resume1Id = upload1.body.data.resume._id;
            expect(upload1.body.data.resume.originalFilename).toBe("evil.pdf");

            // Candidate B cannot download Candidate A's resume
            const otherCandDl = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.candB}`);
            expect(otherCandDl.status).toBe(404);

            // Unauthorized recruiter cannot download
            const unauthRecDl = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(unauthRecDl.status).toBe(404);

            // Publish job & apply using resume1
            const jobRes = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            await request(app)
                .patch(`/api/v1/jobs/${jobRes.body.data.job._id}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "published" });
            await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobRes.body.data.job._id, resumeId: resume1Id });

            // Authorized Org A recruiter CAN download; Org B recruiter CANNOT
            const authRecDl = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(authRecDl.status).toBe(200);
            expect(authRecDl.headers["content-disposition"]).toMatch(/^attachment; filename="/);
            expect(authRecDl.headers["x-content-type-options"]).toBe("nosniff");

            const orgBDl = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(orgBDl.status).toBe(404);

            // Cannot delete resume referenced by an application
            const delUsed = await request(app)
                .delete(`/api/v1/resumes/${resume1Id}`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`);
            expect(delUsed.status).toBe(409);
            expect(delUsed.body.error.code).toBe("RESUME_IN_USE");

            // Replacing with a new unreferenced resume and deleting the new one works
            const upload2 = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "v2.pdf", contentType: "application/pdf" });
            const delUnused = await request(app)
                .delete(`/api/v1/resumes/${upload2.body.data.resume._id}`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`);
            expect(delUnused.status).toBe(200);
        });

        test("regression: recruiters/admins can only access resumes strictly attached to their org's applications", async () => {
            async function createPublishedJobFor(token, title) {
                const created = await request(app)
                    .post("/api/v1/jobs")
                    .set("Authorization", `Bearer ${token}`)
                    .send(validJobPayload({ title }));
                await request(app)
                    .patch(`/api/v1/jobs/${created.body.data.job._id}/status`)
                    .set("Authorization", `Bearer ${token}`)
                    .send({ status: "published" });
                return created.body.data.job;
            }

            // Initialize Candidate A profile so resume uploads sync profile.resumeId
            const profileRes = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ headline: "Backend Engineer", skills: ["Node.js", "MongoDB"] });
            expect(profileRes.status).toBe(200);
            const profileId = profileRes.body.data.profile._id;

            // Upload resume1 and apply to Org A job with resume1
            const up1 = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "orgA_v1.pdf", contentType: "application/pdf" });
            const resume1Id = up1.body.data.resume._id;

            const jobA = await createPublishedJobFor(actors.tokens.recA, "Acme Engineer");
            const appA = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobA._id, resumeId: resume1Id });
            expect(appA.status).toBe(201);
            const appAId = appA.body.data.application._id;

            // 1. Access to attached resume succeeds for both recruiter and admin in Org A
            for (const token of [actors.tokens.recA, actors.tokens.adminA]) {
                const meta = await request(app)
                    .get(`/api/v1/resumes/${resume1Id}`)
                    .set("Authorization", `Bearer ${token}`);
                expect(meta.status).toBe(200);
                const dl = await request(app)
                    .get(`/api/v1/resumes/${resume1Id}/download`)
                    .set("Authorization", `Bearer ${token}`);
                expect(dl.status).toBe(200);
            }

            // Recruiter profile view DOES expose resume1 because it is attached to Org A's application
            const profileWithAttached = await request(app)
                .get(`/api/v1/candidates/${profileId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(profileWithAttached.status).toBe(200);
            expect(profileWithAttached.body.data.profile.resumeId._id).toBe(resume1Id);

            // 2. Candidate uploads a newer unattached resume2 -> Org A CANNOT access metadata or download
            const up2 = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "private_v2.pdf", contentType: "application/pdf" });
            const resume2Id = up2.body.data.resume._id;

            for (const token of [actors.tokens.recA, actors.tokens.adminA]) {
                const metaV2 = await request(app)
                    .get(`/api/v1/resumes/${resume2Id}`)
                    .set("Authorization", `Bearer ${token}`);
                expect(metaV2.status).toBe(404);
                const dlV2 = await request(app)
                    .get(`/api/v1/resumes/${resume2Id}/download`)
                    .set("Authorization", `Bearer ${token}`);
                expect(dlV2.status).toBe(404);
            }

            // 8. Recruiter profile view does NOT expose unrelated newer resume2 metadata
            const profileWithUnattached = await request(app)
                .get(`/api/v1/candidates/${profileId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(profileWithUnattached.status).toBe(200);
            expect(profileWithUnattached.body.data.profile.resumeId).toBeNull();

            // 3. Candidate applies to Org B with resume2 -> cross-org access fails both ways
            const jobB = await createPublishedJobFor(actors.tokens.recB, "Beta Engineer");
            const appB = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobB._id, resumeId: resume2Id });
            expect(appB.status).toBe(201);

            // Org A still cannot access resume2 (attached only to Org B)
            const orgAReadsOrgBResume = await request(app)
                .get(`/api/v1/resumes/${resume2Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(orgAReadsOrgBResume.status).toBe(404);
            // Org B can access resume2, but NOT resume1 (attached only to Org A)
            const orgBReadsOwn = await request(app)
                .get(`/api/v1/resumes/${resume2Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(orgBReadsOwn.status).toBe(200);
            const orgBReadsOrgAResume = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(orgBReadsOrgAResume.status).toBe(404);

            // 5. Historical attached resume remains accessible even after candidate withdraws application
            const withdrawRes = await request(app)
                .patch(`/api/v1/applications/${appAId}/withdraw`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`);
            expect(withdrawRes.status).toBe(200);
            const historyDl = await request(app)
                .get(`/api/v1/resumes/${resume1Id}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(historyDl.status).toBe(200);

            // 6. Candidate retains access to BOTH old (resume1) and current (resume2) resumes
            for (const rid of [resume1Id, resume2Id]) {
                const candMeta = await request(app)
                    .get(`/api/v1/resumes/${rid}`)
                    .set("Authorization", `Bearer ${actors.tokens.candA}`);
                expect(candMeta.status).toBe(200);
                const candDl = await request(app)
                    .get(`/api/v1/resumes/${rid}/download`)
                    .set("Authorization", `Bearer ${actors.tokens.candA}`);
                expect(candDl.status).toBe(200);
            }
        });

        test("regression: null resumeId application and mismatched candidateId/resumeId do not grant access", async () => {
            // Create Org A published job
            const jobRes = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload({ title: "Null Resume Role" }));
            await request(app)
                .patch(`/api/v1/jobs/${jobRes.body.data.job._id}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "published" });
            const jobAId = jobRes.body.data.job._id;

            // Candidate A creates profile and applies WITHOUT any resume (resumeId: null)
            const profRes = await request(app)
                .patch("/api/v1/candidates/me")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ headline: "No Resume Yet" });
            const profId = profRes.body.data.profile._id;

            const appRes = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: jobAId });
            expect(appRes.status).toBe(201);
            expect(appRes.body.data.application.resumeId).toBeNull();

            // 4. Candidate A uploads a resume AFTER applying with null resumeId -> Org A MUST NOT access it
            const lateUp = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .attach("resume", VALID_PDF, { filename: "uploaded_later.pdf", contentType: "application/pdf" });
            const lateResumeId = lateUp.body.data.resume._id;

            const lateMeta = await request(app)
                .get(`/api/v1/resumes/${lateResumeId}`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(lateMeta.status).toBe(404);
            const lateDl = await request(app)
                .get(`/api/v1/resumes/${lateResumeId}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(lateDl.status).toBe(404);

            // Recruiter profile view also hides the unattached late resume
            const profView = await request(app)
                .get(`/api/v1/candidates/${profId}/profile`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(profView.status).toBe(200);
            expect(profView.body.data.profile.resumeId).toBeNull();

            // 7. Inconsistent application record (Org A, candidateId = CandB, resumeId = CandA's resume) MUST NOT grant access
            const candBResume = await request(app)
                .post("/api/v1/resumes")
                .set("Authorization", `Bearer ${actors.tokens.candB}`)
                .attach("resume", VALID_PDF, { filename: "candB_private.pdf", contentType: "application/pdf" });
            const candBResumeId = candBResume.body.data.resume._id;

            const corruptId = mockNewOid();
            mockStore.applications.set(String(corruptId), {
                _id: corruptId,
                jobId: jobAId,
                organizationId: actors.orgA._id,
                candidateId: actors.candA._id,
                resumeId: candBResumeId,
                status: "submitted",
                statusHistory: [],
                appliedAt: new Date()
            });

            const corruptMeta = await request(app)
                .get(`/api/v1/resumes/${candBResumeId}`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(corruptMeta.status).toBe(404);
            const corruptDl = await request(app)
                .get(`/api/v1/resumes/${candBResumeId}/download`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`);
            expect(corruptDl.status).toBe(404);
        });
    });

    describe("Job Applications Module", () => {
        async function createPublishedJob(token, overrides = {}) {
            const created = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${token}`)
                .send(validJobPayload(overrides));
            await request(app)
                .patch(`/api/v1/jobs/${created.body.data.job._id}/status`)
                .set("Authorization", `Bearer ${token}`)
                .send({ status: "published" });
            return created.body.data.job;
        }

        test("candidate applies, duplicate rejected, recruiter cannot apply, draft rejected", async () => {
            const draftJob = await request(app)
                .post("/api/v1/jobs")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send(validJobPayload());
            const draftApply = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: draftJob.body.data.job._id });
            expect(draftApply.status).toBe(400);

            const pubJob = await createPublishedJob(actors.tokens.recA);

            const recApply = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ jobId: pubJob._id });
            expect(recApply.status).toBe(403);

            const apply = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: pubJob._id, coverLetter: "Excited to contribute!" });
            expect(apply.status).toBe(201);
            expect(apply.body.data.application.status).toBe("submitted");
            expect(apply.body.data.application.statusHistory).toHaveLength(1);
            expect(apply.body.data.application.recruiterNotes).toBeUndefined();

            const dup = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: pubJob._id });
            expect(dup.status).toBe(409);
            expect(dup.body.error.code).toBe("DUPLICATE_APPLICATION");
        });

        test("status transitions, history tracking, private notes, withdrawal, and cross-org isolation", async () => {
            const pubJob = await createPublishedJob(actors.tokens.recA);
            const apply = await request(app)
                .post("/api/v1/applications")
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ jobId: pubJob._id });
            const appId = apply.body.data.application._id;

            // Candidate cannot update recruiter notes or status
            const candNotes = await request(app)
                .patch(`/api/v1/applications/${appId}/notes`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`)
                .send({ recruiterNotes: "Hire me!" });
            expect(candNotes.status).toBe(403);

            // Org A recruiter updates private notes
            const notesRes = await request(app)
                .patch(`/api/v1/applications/${appId}/notes`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ recruiterNotes: "Strong Node.js background" });
            expect(notesRes.status).toBe(200);
            expect(notesRes.body.data.application.recruiterNotes).toBe("Strong Node.js background");

            // Candidate MUST NOT see recruiterNotes
            const candView = await request(app)
                .get(`/api/v1/applications/${appId}`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`);
            expect(candView.status).toBe(200);
            expect(candView.body.data.application.recruiterNotes).toBeUndefined();

            // Invalid jump submitted -> hired rejected
            const badTransition = await request(app)
                .patch(`/api/v1/applications/${appId}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "hired" });
            expect(badTransition.status).toBe(400);
            expect(badTransition.body.error.code).toBe("INVALID_STATUS_TRANSITION");

            // Valid transition submitted -> shortlisted
            const goodTransition = await request(app)
                .patch(`/api/v1/applications/${appId}/status`)
                .set("Authorization", `Bearer ${actors.tokens.recA}`)
                .send({ status: "shortlisted", note: "Matches required skills" });
            expect(goodTransition.status).toBe(200);
            expect(goodTransition.body.data.application.statusHistory).toHaveLength(2);
            expect(goodTransition.body.data.application.statusHistory[1].previousStatus).toBe("submitted");
            expect(goodTransition.body.data.application.statusHistory[1].newStatus).toBe("shortlisted");

            // Org B cannot read or list Org A's applications
            const crossApp = await request(app)
                .get(`/api/v1/applications/${appId}`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(crossApp.status).toBe(404);
            const crossList = await request(app)
                .get(`/api/v1/jobs/${pubJob._id}/applications`)
                .set("Authorization", `Bearer ${actors.tokens.recB}`);
            expect(crossList.status).toBe(404);

            // Candidate withdraws eligible application and history records it
            const withdrawn = await request(app)
                .patch(`/api/v1/applications/${appId}/withdraw`)
                .set("Authorization", `Bearer ${actors.tokens.candA}`);
            expect(withdrawn.status).toBe(200);
            expect(withdrawn.body.data.application.status).toBe("withdrawn");
            expect(withdrawn.body.data.application.statusHistory).toHaveLength(3);
        });
    });
});
