process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

const mockStore = {
    orgs: new Map(),
    users: new Map(),
    jobs: new Map(),
    applications: new Map(),
    profiles: new Map(),
    resumes: new Map(),
    analyses: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSame(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    return String(a) === String(b);
}

function mockMatch(doc, query = {}) {
    return Object.entries(query).every(([key, value]) => {
        if (value && typeof value === "object" && Array.isArray(value.$in)) {
            return value.$in.some((item) => mockSame(doc[key], item));
        }
        return mockSame(doc[key], value);
    });
}

function mockWrap(map, raw, hidden = [], populatedFields = []) {
    if (!raw) return null;
    const obj = { ...raw };
    for (const h of hidden) delete obj[h];

    for (const [field, lookupMap] of populatedFields) {
        const val = obj[field];
        if (val != null && lookupMap.has(String(val))) {
            const target = lookupMap.get(String(val));
            obj[field] = { _id: target._id, ...target };
            delete obj[field].passwordHash;
            delete obj[field].tokenVersion;
            delete obj[field].storageKey;
        }
    }

    obj.save = async function save() {
        const updated = {
            ...raw,
            ...this,
            updatedAt: new Date()
        };
        // Restore raw ObjectId references when populated in memory
        for (const [field] of populatedFields) {
            if (updated[field] && typeof updated[field] === "object" && updated[field]._id) {
                updated[field] = updated[field]._id;
            }
        }
        delete updated.save;
        delete updated.toJSON;
        delete updated.toObject;
        map.set(String(updated._id), updated);
        this.updatedAt = updated.updatedAt;
        return this;
    };

    obj.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.toObject;
        for (const h of hidden) delete copy[h];
        return copy;
    };

    return obj;
}

function mockMakeQuery(map, single, query, hidden = []) {
    let sortObj = null;
    const populatedFields = [];

    const execute = async () => {
        let rows = Array.from(map.values()).filter((d) => mockMatch(d, query));
        if (sortObj) {
            const [[field, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => {
                const av = new Date(a[field] || 0).getTime();
                const bv = new Date(b[field] || 0).getTime();
                return dir < 0 ? bv - av : av - bv;
            });
        }
        if (single) return rows[0] ? mockWrap(map, rows[0], hidden, populatedFields) : null;
        return rows.map((r) => mockWrap(map, r, hidden, populatedFields));
    };

    const q = {
        select() { return q; },
        sort(s) { sortObj = s; return q; },
        populate(field) {
            if (field === "candidateId") populatedFields.push([field, mockStore.users]);
            if (field === "resumeId") populatedFields.push([field, mockStore.resumes]);
            return q;
        },
        lean: () => execute(),
        then: (res, rej) => execute().then(res, rej)
    };
    return q;
}

jest.mock("../src/models/User", () => ({
    User: {
        findById: (id) => mockMakeQuery(mockStore.users, true, { _id: id }, ["passwordHash"])
    }
}));

jest.mock("../src/models/Organization", () => ({
    Organization: {
        findById: (id) => mockMakeQuery(mockStore.orgs, true, { _id: id })
    }
}));

jest.mock("../src/models/Job", () => ({
    ...jest.requireActual("../src/models/Job"),
    Job: {
        find: (q) => mockMakeQuery(mockStore.jobs, false, q),
        findOne: (q) => mockMakeQuery(mockStore.jobs, true, q),
        findById: (id) => mockMakeQuery(mockStore.jobs, true, { _id: id })
    }
}));

jest.mock("../src/models/Application", () => ({
    ...jest.requireActual("../src/models/Application"),
    Application: {
        find: (q) => mockMakeQuery(mockStore.applications, false, q),
        findOne: (q) => mockMakeQuery(mockStore.applications, true, q)
    }
}));

jest.mock("../src/models/CandidateProfile", () => ({
    ...jest.requireActual("../src/models/CandidateProfile"),
    CandidateProfile: {
        find: (q) => mockMakeQuery(mockStore.profiles, false, q),
        findOne: (q) => mockMakeQuery(mockStore.profiles, true, q)
    }
}));

jest.mock("../src/models/ResumeAnalysis", () => ({
    ResumeAnalysis: {
        find: (q) => mockMakeQuery(mockStore.analyses, false, q)
    }
}));

jest.mock("../src/models/Notification", () => ({
    ...jest.requireActual("../src/models/Notification"),
    Notification: {
        create: jest.fn(async (data) => ({ _id: mockNewOid(), ...data, toJSON: () => data }))
    }
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");
const mlClient = require("../src/services/mlClient.service");
const { calculateExperienceYears } = require("../src/services/recruiterIntelligence.service");

function makeUser(role, email, fullName, orgId = null) {
    const user = {
        _id: mockNewOid(),
        role,
        email,
        fullName,
        organizationId: orgId,
        status: "active",
        tokenVersion: 0,
        passwordHash: "hashed-secret"
    };
    mockStore.users.set(String(user._id), user);
    return user;
}

describe("Recruiter Intelligence API & Lifecycle", () => {
    const originalFetch = global.fetch;
    const savedMlUrl = process.env.ML_SERVICE_URL;
    const savedMlKey = process.env.ML_SERVICE_API_KEY;

    let orgA;
    let orgB;
    let recA;
    let adminA;
    let recB;
    let cand1;
    let cand2;
    let cand3;
    let candNoData;
    let jobA;
    let jobA2;
    let jobB;
    let app1;
    let app2;
    let app3;
    let appNoData;
    let appB;

    let tokenRecA;
    let tokenAdminA;
    let tokenRecB;
    let tokenCand1;

    beforeEach(() => {
        Object.values(mockStore).forEach((m) => m.clear());
        mlClient.resetCircuitBreaker();
        process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
        process.env.ML_SERVICE_API_KEY = "test-ml-internal-key";

        orgA = { _id: mockNewOid(), name: "Acme Corp", slug: "acme", status: "active" };
        orgB = { _id: mockNewOid(), name: "Other Org", slug: "other", status: "active" };
        mockStore.orgs.set(String(orgA._id), orgA);
        mockStore.orgs.set(String(orgB._id), orgB);

        recA = makeUser("recruiter", "recA@acme.com", "Rec A", orgA._id);
        adminA = makeUser("admin", "adminA@acme.com", "Admin A", orgA._id);
        recB = makeUser("recruiter", "recB@other.com", "Rec B", orgB._id);
        cand1 = makeUser("candidate", "alice@example.com", "Alice Dev");
        cand2 = makeUser("candidate", "bob@example.com", "Bob Ops");
        cand3 = makeUser("candidate", "cara@example.com", "Cara Cloud");
        candNoData = makeUser("candidate", "dan@example.com", "Dan Blank");

        tokenRecA = signAccessToken(recA);
        tokenAdminA = signAccessToken(adminA);
        tokenRecB = signAccessToken(recB);
        tokenCand1 = signAccessToken(cand1);

        jobA = {
            _id: mockNewOid(),
            organizationId: orgA._id,
            title: "Senior DevOps Engineer",
            description: "Manage cloud infrastructure, CI/CD pipelines, Docker, Kubernetes, and AWS workloads.",
            requiredSkills: ["Docker", "Kubernetes", "AWS", "CI/CD"],
            preferredSkills: ["Terraform", "Prometheus"],
            experienceLevel: "senior",
            minimumExperience: 3,
            location: "Remote",
            status: "published",
            createdAt: new Date()
        };
        jobA2 = {
            _id: mockNewOid(),
            organizationId: orgA._id,
            title: "Backend Node Engineer",
            description: "Build scalable Express APIs with MongoDB.",
            requiredSkills: ["Node.js", "MongoDB"],
            preferredSkills: ["Docker"],
            experienceLevel: "mid",
            minimumExperience: 2,
            location: "Bangalore",
            status: "draft",
            createdAt: new Date()
        };
        jobB = {
            _id: mockNewOid(),
            organizationId: orgB._id,
            title: "Org B Secret Job",
            description: "Confidential Org B role.",
            requiredSkills: ["AWS"],
            preferredSkills: [],
            experienceLevel: "mid",
            minimumExperience: 2,
            location: "Remote",
            status: "published",
            createdAt: new Date()
        };
        mockStore.jobs.set(String(jobA._id), jobA);
        mockStore.jobs.set(String(jobA2._id), jobA2);
        mockStore.jobs.set(String(jobB._id), jobB);

        const res1 = { _id: mockNewOid(), userId: cand1._id, originalFilename: "alice.pdf", storageKey: "secret/key/1" };
        const res2 = { _id: mockNewOid(), userId: cand2._id, originalFilename: "bob.pdf", storageKey: "secret/key/2" };
        const res3 = { _id: mockNewOid(), userId: cand3._id, originalFilename: "cara.pdf", storageKey: "secret/key/3" };
        mockStore.resumes.set(String(res1._id), res1);
        mockStore.resumes.set(String(res2._id), res2);
        mockStore.resumes.set(String(res3._id), res3);

        mockStore.profiles.set(String(cand1._id), {
            _id: mockNewOid(),
            userId: cand1._id,
            fullName: "Alice Dev",
            headline: "DevOps Engineer",
            location: "Bangalore",
            skills: ["Docker", "Kubernetes", "AWS", "CI/CD", "Terraform"],
            workExperience: [
                {
                    company: "TechOne",
                    title: "DevOps Engineer",
                    startDate: new Date("2022-01-01"),
                    endDate: new Date("2026-01-01"),
                    isCurrent: false
                }
            ],
            education: [{ degree: "B.Tech CS", institution: "NIT" }],
            profileCompletionPercentage: 90
        });
        mockStore.profiles.set(String(cand2._id), {
            _id: mockNewOid(),
            userId: cand2._id,
            fullName: "Bob Ops",
            headline: "Cloud Intern",
            location: "Delhi",
            skills: ["Docker", "AWS"],
            workExperience: [
                {
                    company: "CloudLabs",
                    title: "Cloud Intern",
                    startDate: new Date("2025-01-01"),
                    endDate: new Date("2026-01-01"),
                    isCurrent: false
                }
            ],
            education: [{ degree: "BCA", institution: "DU" }],
            profileCompletionPercentage: 70
        });
        mockStore.profiles.set(String(cand3._id), {
            _id: mockNewOid(),
            userId: cand3._id,
            fullName: "Cara Cloud",
            headline: "SRE",
            location: "Remote",
            skills: ["Docker", "Kubernetes", "AWS", "Prometheus"],
            workExperience: [
                {
                    company: "InfraCo",
                    title: "SRE",
                    startDate: new Date("2023-06-01"),
                    endDate: new Date("2026-06-01"),
                    isCurrent: false
                }
            ],
            education: [{ degree: "M.Tech", institution: "IIT" }],
            profileCompletionPercentage: 85
        });

        mockStore.analyses.set("an1", {
            _id: mockNewOid(),
            userId: cand1._id,
            resumeId: res1._id,
            processingStatus: "completed",
            parserSource: "ml_service",
            extractedData: { skills: ["Docker", "Kubernetes", "AWS", "CI/CD", "Terraform"] },
            createdAt: new Date()
        });
        mockStore.analyses.set("an2", {
            _id: mockNewOid(),
            userId: cand2._id,
            resumeId: res2._id,
            processingStatus: "completed",
            parserSource: "ml_service",
            extractedData: { skills: ["Docker", "AWS"] },
            createdAt: new Date()
        });
        mockStore.analyses.set("an3", {
            _id: mockNewOid(),
            userId: cand3._id,
            resumeId: res3._id,
            processingStatus: "completed",
            parserSource: "ml_service",
            extractedData: { skills: ["Docker", "Kubernetes", "AWS", "Prometheus"] },
            createdAt: new Date()
        });

        app1 = {
            _id: mockNewOid(),
            jobId: jobA._id,
            candidateId: cand1._id,
            organizationId: orgA._id,
            resumeId: res1._id,
            status: "shortlisted",
            statusHistory: [],
            appliedAt: new Date("2026-12-01")
        };
        app2 = {
            _id: mockNewOid(),
            jobId: jobA._id,
            candidateId: cand2._id,
            organizationId: orgA._id,
            resumeId: res2._id,
            status: "submitted",
            statusHistory: [],
            appliedAt: new Date("2026-12-02")
        };
        app3 = {
            _id: mockNewOid(),
            jobId: jobA._id,
            candidateId: cand3._id,
            organizationId: orgA._id,
            resumeId: res3._id,
            status: "interview",
            statusHistory: [],
            appliedAt: new Date("2026-12-03")
        };
        appNoData = {
            _id: mockNewOid(),
            jobId: jobA._id,
            candidateId: candNoData._id,
            organizationId: orgA._id,
            resumeId: null,
            status: "submitted",
            statusHistory: [],
            appliedAt: new Date("2026-12-04")
        };
        appB = {
            _id: mockNewOid(),
            jobId: jobB._id,
            candidateId: cand1._id,
            organizationId: orgB._id,
            resumeId: res1._id,
            status: "submitted",
            statusHistory: [],
            appliedAt: new Date("2026-12-05")
        };
        [app1, app2, app3, appNoData, appB].forEach((a) => mockStore.applications.set(String(a._id), a));

        // Mock ONLY the internal FastAPI /internal/v1/match endpoint
        global.fetch = jest.fn(async (url, opts) => {
            expect(url).toBe("http://127.0.0.1:8000/internal/v1/match");
            expect(opts.headers["X-Internal-API-Key"]).toBe("test-ml-internal-key");
            const body = JSON.parse(opts.body);
            const text = String(body.resume_text || "").toLowerCase();
            const sim = text.includes("terraform") ? 0.6123 : text.includes("prometheus") ? 0.5411 : 0.3012;
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    lexical_similarity: sim,
                    top_overlapping_terms: ["docker", "aws"],
                    explanation: "Uncalibrated TF-IDF cosine similarity."
                })
            };
        });
    });

    afterEach(() => {
        global.fetch = originalFetch;
        if (savedMlUrl === undefined) delete process.env.ML_SERVICE_URL;
        else process.env.ML_SERVICE_URL = savedMlUrl;
        if (savedMlKey === undefined) delete process.env.ML_SERVICE_API_KEY;
        else process.env.ML_SERVICE_API_KEY = savedMlKey;
    });

    test("enforces authentication (401), blocks candidates (403), and allows recruiter/admin", async () => {
        expect((await request(app).get("/api/v1/recruiter/intelligence/analytics")).status).toBe(401);
        expect(
            (await request(app).get("/api/v1/recruiter/intelligence/analytics").set("Authorization", `Bearer ${tokenCand1}`)).status
        ).toBe(403);
        expect(
            (await request(app).get(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/rankings`).set("Authorization", `Bearer ${tokenCand1}`)).status
        ).toBe(403);
        expect(
            (await request(app).get("/api/v1/recruiter/intelligence/analytics").set("Authorization", `Bearer ${tokenAdminA}`)).status
        ).toBe(200);
    });

    test("enforces strict organization-level tenant isolation across rankings, compare, and analytics", async () => {
        const crossRank = await request(app)
            .get(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/rankings`)
            .set("Authorization", `Bearer ${tokenRecB}`);
        expect(crossRank.status).toBe(404);

        const crossCompare = await request(app)
            .post(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/compare`)
            .set("Authorization", `Bearer ${tokenRecB}`)
            .send({ applicationIds: [String(app1._id), String(app2._id)] });
        expect(crossCompare.status).toBe(404);

        // Org A trying to sneak Org B's application ID into compare
        const mixedCompare = await request(app)
            .post(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/compare`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ applicationIds: [String(app1._id), String(appB._id)] });
        expect(mixedCompare.status).toBe(404);

        const analyticsB = await request(app)
            .get("/api/v1/recruiter/intelligence/analytics")
            .set("Authorization", `Bearer ${tokenRecB}`);
        expect(analyticsB.status).toBe(200);
        expect(analyticsB.body.data.jobs.total).toBe(1);
        expect(analyticsB.body.data.applications.total).toBe(1);
        expect(analyticsB.body.data.jobBreakdown[0].title).toBe("Org B Secret Job");
    });

    test("ranks candidates with explainable FastAPI TF-IDF + separate skill coverage, and never fabricates missing data", async () => {
        const res = await request(app)
            .get(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/rankings`)
            .set("Authorization", `Bearer ${tokenRecA}`);

        expect(res.status).toBe(200);
        const { summary, candidates } = res.body.data;
        expect(summary.totalApplicants).toBe(4);
        expect(summary.mlEngineSource).toBe("ml_service_tfidf");
        expect(candidates[0].candidate.fullName).toBe("Alice Dev");
        expect(candidates[0].matching.requiredCoverage).toMatchObject({ matched: 4, total: 4, percentage: 100 });
        expect(candidates[0].matching.preferredCoverage).toMatchObject({ matched: 1, total: 2, percentage: 50 });
        expect(candidates[0].matching.missingRequiredSkills).toEqual([]);
        expect(candidates[0].matching.missingPreferredSkills).toEqual(["Prometheus"]);
        expect(candidates[0].lexicalAnalysis.isCalibratedPercentage).toBe(false);
        expect(candidates[0].lexicalAnalysis.lexicalSimilarity).toBe(0.6123);
        expect(candidates[0].candidate.experienceYears).toBeGreaterThan(3.5);

        // Candidate with zero resume/profile data must NOT get fabricated score or experience
        const blank = candidates.find((c) => c.candidate.fullName === "Dan Blank");
        expect(blank.evidence.hasEvidence).toBe(false);
        expect(blank.matching.skillCoverageScore).toBeNull();
        expect(blank.lexicalAnalysis.lexicalSimilarity).toBeNull();
        expect(blank.candidate.experienceYears).toBeNull();

        // Storage keys and private emails are never exposed
        const bodyStr = JSON.stringify(res.body);
        expect(bodyStr).not.toContain("secret/key/");
        expect(bodyStr).not.toContain("alice@example.com");
    });

    test("falls back gracefully to rule_based_fallback when FastAPI ML service is unreachable", async () => {
        global.fetch = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"));

        const res = await request(app)
            .get(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/rankings`)
            .set("Authorization", `Bearer ${tokenRecA}`);

        expect(res.status).toBe(200);
        expect(res.body.data.summary.mlEngineSource).toBe("rule_based_fallback");
        expect(res.body.data.candidates[0].candidate.fullName).toBe("Alice Dev");
        expect(res.body.data.candidates[0].matching.skillCoverageScore).toBe(88);
        expect(res.body.data.candidates[0].lexicalAnalysis.lexicalSimilarity).toBeNull();
    });

    test("supports filtering by skills, experience, score, similarity, and application status", async () => {
        const res = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jobA._id}/rankings?skills=Kubernetes&minExperience=3&minCoverage=70&minSimilarity=0.5&status=shortlisted`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);

        expect(res.status).toBe(200);
        expect(res.body.data.candidates).toHaveLength(1);
        expect(res.body.data.candidates[0].candidate.fullName).toBe("Alice Dev");

        // Overlapping work experience ranges merge cleanly without double-counting
        const merged = calculateExperienceYears([
            { startDate: "2022-01-01", endDate: "2024-01-01" },
            { startDate: "2023-01-01", endDate: "2025-01-01" }
        ]);
        expect(merged).toBe(3);
    });

    test("compares up to 3 candidates side-by-side and rejects invalid selection sizes", async () => {
        const tooFew = await request(app)
            .post(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/compare`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ applicationIds: [String(app1._id)] });
        expect(tooFew.status).toBe(400);

        const tooMany = await request(app)
            .post(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/compare`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ applicationIds: [String(app1._id), String(app2._id), String(app3._id), String(appNoData._id)] });
        expect(tooMany.status).toBe(400);

        const ok = await request(app)
            .post(`/api/v1/recruiter/intelligence/jobs/${jobA._id}/compare`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ applicationIds: [String(app1._id), String(app2._id), String(app3._id)] });

        expect(ok.status).toBe(200);
        expect(ok.body.data.candidates).toHaveLength(3);
        expect(ok.body.data.sharedSkills).toEqual(expect.arrayContaining(["Docker", "AWS"]));
        expect(ok.body.data.uniqueSkillsByApplicationId[String(app1._id)]).toEqual(
            expect.arrayContaining(["CI/CD", "Terraform"])
        );
        expect(ok.body.data.uniqueSkillsByApplicationId[String(app3._id)]).toEqual(["Prometheus"]);
    });

    test("computes accurate org analytics and enforces application lifecycle transitions", async () => {
        const analytics = await request(app)
            .get("/api/v1/recruiter/intelligence/analytics")
            .set("Authorization", `Bearer ${tokenRecA}`);

        expect(analytics.status).toBe(200);
        expect(analytics.body.data.jobs).toMatchObject({ total: 2, published: 1, draft: 1 });
        expect(analytics.body.data.applications.total).toBe(4);
        expect(analytics.body.data.applications.byStatus).toMatchObject({
            applied: 2,
            shortlisted: 1,
            interview: 1,
            selected: 0,
            rejected: 0
        });
        expect(analytics.body.data.applications.rates.shortlistRate).toBe(50);

        // Reuse existing PATCH /api/v1/applications/:id/status lifecycle endpoint
        const toInterview = await request(app)
            .patch(`/api/v1/applications/${app1._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "interview", note: "Strong DevOps foundation" });
        expect(toInterview.status).toBe(200);
        expect(toInterview.body.data.application.status).toBe("interview");

        const toSelected = await request(app)
            .patch(`/api/v1/applications/${app1._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "hired", note: "Selected after panel round" });
        expect(toSelected.status).toBe(200);
        expect(toSelected.body.data.application.status).toBe("hired");

        const invalidBack = await request(app)
            .patch(`/api/v1/applications/${app1._id}/status`)
            .set("Authorization", `Bearer ${tokenRecA}`)
            .send({ status: "submitted" });
        expect(invalidBack.status).toBe(400);
    });

    test("regression: returns junior candidate with Docker and Git when filtering skills with zero numeric thresholds and null experienceYears", async () => {
        const junior = makeUser("candidate", "riya@example.com", "Riya Kumari");
        const jrResume = {
            _id: mockNewOid(),
            userId: junior._id,
            originalFilename: "riya_devops.pdf",
            storageKey: "secret/key/riya"
        };
        mockStore.resumes.set(String(jrResume._id), jrResume);

        const jrJob = {
            _id: mockNewOid(),
            organizationId: orgA._id,
            title: "Junior DevOps Engineer",
            description: "Entry-level DevOps role working with Linux, Git, Docker, AWS, Jenkins, Kubernetes, Terraform.",
            requiredSkills: ["Linux", "Git", "Docker", "AWS", "Jenkins", "Kubernetes", "Terraform"],
            preferredSkills: [],
            experienceLevel: "entry",
            minimumExperience: 0,
            location: "Remote",
            status: "published",
            createdAt: new Date()
        };
        mockStore.jobs.set(String(jrJob._id), jrJob);

        // No workExperience dates -> experienceYears will be null
        mockStore.profiles.set(String(junior._id), {
            _id: mockNewOid(),
            userId: junior._id,
            fullName: "Riya Kumari",
            headline: "Junior DevOps Engineer",
            skills: ["linux", "git", "docker", "aws", "jenkins", "k8s", "terraform"],
            workExperience: [],
            education: [],
            profileCompletionPercentage: 60
        });
        mockStore.analyses.set("an-riya", {
            _id: mockNewOid(),
            userId: junior._id,
            resumeId: jrResume._id,
            processingStatus: "completed",
            parserSource: "ml_service",
            extractedData: { skills: ["Linux", "Git", "Docker", "AWS", "Jenkins", "Kubernetes", "Terraform"] },
            createdAt: new Date()
        });
        const jrApp = {
            _id: mockNewOid(),
            jobId: jrJob._id,
            candidateId: junior._id,
            organizationId: orgA._id,
            resumeId: jrResume._id,
            status: "interview",
            statusHistory: [],
            appliedAt: new Date()
        };
        mockStore.applications.set(String(jrApp._id), jrApp);

        // Exact bug reproduction: "Docker, Git" + minExperience=0 + minCoverage=0 + minSimilarity=0
        const exactBugRes = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jrJob._id}/rankings?skills=Docker%2C%20Git&minExperience=0&minCoverage=0&minSimilarity=0`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);

        expect(exactBugRes.status).toBe(200);
        expect(exactBugRes.body.data.candidates).toHaveLength(1);
        expect(exactBugRes.body.data.candidates[0].candidate.fullName).toBe("Riya Kumari");
        expect(exactBugRes.body.data.candidates[0].candidate.experienceYears).toBeNull();
        expect(exactBugRes.body.data.candidates[0].matching.skillCoverageScore).toBe(100);

        // Case/whitespace/alias normalization (" docker , GIT , k8s ")
        const aliasRes = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jrJob._id}/rankings?skills=${encodeURIComponent("  docker , GIT , k8s  ")}`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);
        expect(aliasRes.status).toBe(200);
        expect(aliasRes.body.data.candidates).toHaveLength(1);

        // AND logic: missing skill excludes candidate
        const andMissRes = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jrJob._id}/rankings?skills=${encodeURIComponent("Docker, Ansible")}`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);
        expect(andMissRes.status).toBe(200);
        expect(andMissRes.body.data.candidates).toHaveLength(0);

        // Positive minExperience (>0) properly excludes candidate with null experienceYears
        const posExpRes = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jrJob._id}/rankings?skills=${encodeURIComponent("Docker, Git")}&minExperience=1`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);
        expect(posExpRes.status).toBe(200);
        expect(posExpRes.body.data.candidates).toHaveLength(0);

        // minSimilarity=0 still returns candidate even when FastAPI fallback leaves lexicalSimilarity null
        global.fetch = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"));
        const fallbackZeroRes = await request(app)
            .get(
                `/api/v1/recruiter/intelligence/jobs/${jrJob._id}/rankings?skills=${encodeURIComponent("Docker, Git")}&minExperience=0&minCoverage=0&minSimilarity=0`
            )
            .set("Authorization", `Bearer ${tokenRecA}`);
        expect(fallbackZeroRes.status).toBe(200);
        expect(fallbackZeroRes.body.data.candidates).toHaveLength(1);
        expect(fallbackZeroRes.body.data.candidates[0].lexicalAnalysis.lexicalSimilarity).toBeNull();
    });
});
