process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");
const mockStore = {
    users: new Map(),
    orgs: new Map(),
    jobs: new Map(),
    applications: new Map(),
    interviews: new Map(),
    questions: new Map(),
    assessments: new Map(),
    assignments: new Map(),
    attempts: new Map(),
    configs: new Map(),
    auditLogs: new Map()
};

function mockOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockMatches(doc, query = {}) {
    return Object.entries(query || {}).every(([k, cond]) => {
        if (k === "$or") return cond.some((sub) => mockMatches(doc, sub));
        const val = doc[k];
        if (cond instanceof RegExp) return cond.test(String(val ?? ""));
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$ne" in cond) return cond.$ne === null ? val != null : String(val) !== String(cond.$ne);
            if ("$in" in cond) return cond.$in.map(String).includes(String(val));
            return true;
        }
        if (cond === null) return val == null;
        return String(val) === String(cond);
    });
}

function mockApplySelect(doc, selectStr) {
    const copy = { ...doc };
    if (!selectStr) return copy;
    const tokens = String(selectStr).trim().split(/\s+/).filter(Boolean);
    const hasInclude = tokens.some((t) => !t.startsWith("+") && !t.startsWith("-"));
    if (hasInclude) {
        const out = { _id: copy._id };
        for (const t of tokens) {
            if (!t.startsWith("+") && !t.startsWith("-") && copy[t] !== undefined) {
                out[t] = copy[t];
            }
        }
        return out;
    }
    return copy;
}

function mockWrap(map, raw, selectStr = "") {
    if (!raw) return null;
    const base = { ...raw };
    if (selectStr) {
        const tokens = String(selectStr).trim().split(/\s+/).filter(Boolean);
        const hasInclude = tokens.some((t) => !t.startsWith("+") && !t.startsWith("-"));
        if (hasInclude) {
            const kept = { _id: raw._id };
            for (const t of tokens) {
                if (raw[t] !== undefined) kept[t] = raw[t];
            }
            Object.keys(base).forEach((k) => { if (!(k in kept)) delete base[k]; });
        }
    }
    base.save = async function save() {
        const next = { ...raw, ...this, updatedAt: new Date() };
        delete next.save;
        delete next.toJSON;
        map.set(String(next._id), next);
        return this;
    };
    base.toJSON = function toJSON() {
        const copy = { ...this };
        delete copy.save;
        delete copy.toJSON;
        delete copy.passwordHash;
        delete copy.tokenVersion;
        return copy;
    };
    return base;
}

function mockQuery(map, single, query) {
    let selectStr = "";
    let sortObj = null;
    let skipN = 0;
    let limitN = null;
    let wantLean = false;

    const exec = async () => {
        let rows = [...map.values()].filter((d) => mockMatches(d, query));
        if (sortObj) {
            const [[f, dir]] = Object.entries(sortObj);
            rows.sort((a, b) => (new Date(a[f] || 0).getTime() - new Date(b[f] || 0).getTime()) * dir);
        }
        if (skipN) rows = rows.slice(skipN);
        if (limitN != null) rows = rows.slice(0, limitN);

        const format = (r) => {
            if (wantLean) {
                const c = mockApplySelect(r, selectStr);
                if (r.feedback !== undefined && !String(selectStr).includes("+feedback")) {
                    delete c.feedback;
                }
                if (r.correctOptionIndex !== undefined && !String(selectStr).includes("+correctOptionIndex")) {
                    delete c.correctOptionIndex;
                }
                if (r.explanation !== undefined && !String(selectStr).includes("+explanation")) {
                    delete c.explanation;
                }
                return c;
            }
            return mockWrap(map, r, selectStr);
        };
        if (single) return rows[0] ? format(rows[0]) : null;
        return rows.map(format);
    };

    const q = {
        select: (s) => { selectStr = s; return q; },
        populate: () => q,
        sort: (s) => { sortObj = s; return q; },
        skip: (n) => { skipN = n; return q; },
        limit: (n) => { limitN = n; return q; },
        lean: () => { wantLean = true; return exec(); },
        then: (res, rej) => exec().then(res, rej)
    };
    return q;
}

function mockMakeModel(map, defaults = {}) {
    return {
        db: { readyState: 1 },
        find: (q) => mockQuery(map, false, q),
        findOne: (q) => mockQuery(map, true, q),
        findById: (id) => mockQuery(map, true, { _id: id }),
        countDocuments: async (q) => [...map.values()].filter((d) => mockMatches(d, q)).length,
        create: async (payload) => {
            const doc = {
                _id: payload._id || mockOid(),
                ...defaults,
                ...payload,
                createdAt: new Date(),
                updatedAt: new Date()
            };
            map.set(String(doc._id), doc);
            return mockWrap(map, doc);
        },
        deleteOne: async (q) => {
            for (const [k, v] of map.entries()) {
                if (mockMatches(v, q)) {
                    map.delete(k);
                    return { deletedCount: 1 };
                }
            }
            return { deletedCount: 0 };
        }
    };
}

const DEFAULT_PERMS = {
    canManageJobs: true,
    canCreateQuestions: true,
    canBrowseGlobalLibrary: true,
    canAssignAssessments: true,
    canViewAssessmentResults: true,
    canManageOrgAssessments: false
};
const DEFAULT_POLICIES = {
    allowGlobalQuestionLibrary: true,
    requireOrgAdminPublishApproval: false,
    defaultPassingPercentage: 70
};

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["super_admin", "admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "pending"],
    DEFAULT_RECRUITER_PERMISSIONS: DEFAULT_PERMS,
    User: mockMakeModel(mockStore.users, { status: "active", tokenVersion: 0, permissions: { ...DEFAULT_PERMS } })
}));
jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "pending", "rejected"],
    ORGANIZATION_VERIFICATION_STATUSES: ["unverified", "pending", "verified", "rejected"],
    DEFAULT_ORG_POLICIES: DEFAULT_POLICIES,
    Organization: mockMakeModel(mockStore.orgs, { status: "active", verificationStatus: "verified", policies: { ...DEFAULT_POLICIES } })
}));
jest.mock("../src/models/Job", () => ({
    JOB_STATUSES: ["draft", "published", "closed", "archived"],
    EMPLOYMENT_TYPES: ["full_time", "part_time", "internship", "contract"],
    WORKPLACE_TYPES: ["onsite", "hybrid", "remote"],
    EXPERIENCE_LEVELS: ["entry", "junior", "mid", "senior", "lead"],
    Job: mockMakeModel(mockStore.jobs, { status: "published" })
}));
jest.mock("../src/models/Application", () => ({
    APPLICATION_STATUSES: ["submitted", "under_review", "shortlisted", "interview", "hired", "rejected", "withdrawn"],
    Application: mockMakeModel(mockStore.applications, { status: "submitted" })
}));
jest.mock("../src/models/Interview", () => ({
    INTERVIEW_STATUSES: ["scheduled", "completed", "cancelled", "rescheduled"],
    INTERVIEW_MODES: ["online", "onsite", "phone"],
    INTERVIEW_RECOMMENDATIONS: ["strong_hire", "hire", "hold", "no_hire"],
    Interview: mockMakeModel(mockStore.interviews, { status: "scheduled" })
}));
jest.mock("../src/models/AssessmentQuestion", () => ({
    AssessmentQuestion: mockMakeModel(mockStore.questions, { status: "approved", usageCount: 0 })
}));
jest.mock("../src/models/Assessment", () => ({
    Assessment: mockMakeModel(mockStore.assessments, { status: "draft", questionIds: [] })
}));
jest.mock("../src/models/AssessmentAssignment", () => ({
    AssessmentAssignment: mockMakeModel(mockStore.assignments, { status: "assigned" })
}));
jest.mock("../src/models/AssessmentAttempt", () => ({
    AssessmentAttempt: mockMakeModel(mockStore.attempts, { status: "submitted" })
}));
jest.mock("../src/models/AssessmentConfiguration", () => ({
    AssessmentConfiguration: mockMakeModel(mockStore.configs, { singletonKey: "default" })
}));
jest.mock("../src/models/AuditLog", () => ({
    AUDIT_CATEGORIES: ["auth", "user", "organization", "payment", "refund", "invoice", "expense", "settings", "security"],
    AUDIT_SEVERITIES: ["info", "warning", "critical"],
    AUDIT_RESULTS: ["success", "failure", "denied"],
    AuditLog: mockMakeModel(mockStore.auditLogs)
}));
jest.mock("../src/models/Invitation", () => ({
    INVITATION_STATUSES: ["pending", "accepted", "revoked", "expired"],
    Invitation: mockMakeModel(new Map())
}));
jest.mock("../src/models/Resume", () => ({
    RESUME_STATUSES: ["active", "deleted"],
    Resume: mockMakeModel(new Map())
}));

const request = require("supertest");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/tokens");

function bearer(user) {
    return `Bearer ${signAccessToken(user)}`;
}

describe("Platform Hierarchy, Interviews, Policies & Consolidated Reports", () => {
    let superAdmin, orgA, orgB, adminA, recruiterA, recruiterLimited, candidate1, jobA, appA, appB, globalQ;

    beforeEach(() => {
        Object.values(mockStore).forEach((m) => m.clear());

        orgA = { _id: mockOid(), name: "Acme Corp", companyEmail: "hr@acme.test", status: "active", verificationStatus: "verified", policies: { ...DEFAULT_POLICIES } };
        orgB = { _id: mockOid(), name: "Beta Labs", companyEmail: "hr@beta.test", status: "active", verificationStatus: "verified", policies: { ...DEFAULT_POLICIES } };
        mockStore.orgs.set(String(orgA._id), orgA);
        mockStore.orgs.set(String(orgB._id), orgB);

        superAdmin = { _id: mockOid(), fullName: "Platform Owner", email: "owner@talentiq.test", role: "super_admin", status: "active", tokenVersion: 0, organizationId: null };
        adminA = { _id: mockOid(), fullName: "Acme Admin", email: "admin@acme.test", role: "admin", status: "active", tokenVersion: 0, organizationId: orgA._id };
        recruiterA = {
            _id: mockOid(), fullName: "Acme Recruiter", email: "rec@acme.test", role: "recruiter", status: "active", tokenVersion: 0, organizationId: orgA._id,
            permissions: { canManageJobs: true, canCreateQuestions: true, canBrowseGlobalLibrary: true, canAssignAssessments: true, canViewAssessmentResults: true, canManageOrgAssessments: true }
        };
        recruiterLimited = {
            _id: mockOid(), fullName: "Limited Recruiter", email: "lim@acme.test", role: "recruiter", status: "active", tokenVersion: 0, organizationId: orgA._id,
            permissions: { canManageJobs: false, canCreateQuestions: false, canBrowseGlobalLibrary: false, canAssignAssessments: false, canViewAssessmentResults: false, canManageOrgAssessments: false }
        };
        candidate1 = { _id: mockOid(), fullName: "Jane Doe", email: "jane@cand.test", role: "candidate", status: "active", tokenVersion: 0, organizationId: null };

        for (const u of [superAdmin, adminA, recruiterA, recruiterLimited, candidate1]) {
            mockStore.users.set(String(u._id), u);
        }

        jobA = { _id: mockOid(), organizationId: orgA._id, createdBy: recruiterA._id, title: "Cloud Engineer", status: "published" };
        mockStore.jobs.set(String(jobA._id), jobA);

        appA = { _id: mockOid(), organizationId: orgA._id, jobId: jobA._id, candidateId: candidate1._id, status: "shortlisted" };
        appB = { _id: mockOid(), organizationId: orgB._id, jobId: mockOid(), candidateId: mockOid(), status: "hired" };
        mockStore.applications.set(String(appA._id), appA);
        mockStore.applications.set(String(appB._id), appB);

        globalQ = {
            _id: mockOid(), scope: "global", organizationId: null, subject: "aws", category: "cloud_devops", topic: "IAM", difficulty: "beginner",
            questionText: "What enforces least-privilege access in AWS?", options: ["IAM Policy", "VPC", "S3", "Route53"],
            correctOptionIndex: 0, explanation: "IAM policies define permissions.", status: "approved", source: "manual"
        };
        mockStore.questions.set(String(globalQ._id), globalQ);
    });

    test("Interview lifecycle: schedule, feedback stored privately, cross-org blocked, candidate view redacts feedback", async () => {
        const sched = await request(app)
            .post("/api/v1/interviews")
            .set("Authorization", bearer(recruiterA))
            .send({
                applicationId: String(appA._id),
                roundName: "Technical Round 1",
                scheduledAt: "2027-01-15T10:00:00.000Z",
                durationMinutes: 60,
                mode: "online",
                meetingLinkOrLocation: "https://meet.example.com/tech1"
            });
        expect(sched.status).toBe(201);
        const interviewId = sched.body.data.interview._id;

        // Cross-org scheduling rejected
        const crossOrg = await request(app)
            .post("/api/v1/interviews")
            .set("Authorization", bearer(recruiterA))
            .send({
                applicationId: String(appB._id),
                roundName: "Sneaky Round",
                scheduledAt: "2027-01-16T10:00:00.000Z"
            });
        expect(crossOrg.status).toBe(404);

        // Submit private feedback
        const fb = await request(app)
            .post(`/api/v1/interviews/${interviewId}/feedback`)
            .set("Authorization", bearer(recruiterA))
            .send({ rating: 5, strengths: "Strong K8s", concerns: "None", recommendation: "strong_hire", notes: "Confidential salary hint" });
        expect(fb.status).toBe(200);
        expect(fb.body.data.interview.status).toBe("completed");

        // Candidate view strictly redacts feedback & notes
        const candView = await request(app)
            .get("/api/v1/interviews/my")
            .set("Authorization", bearer(candidate1));
        expect(candView.status).toBe(200);
        expect(candView.body.data.interviews).toHaveLength(1);
        expect(candView.body.data.interviews[0].feedback).toBeUndefined();
        expect(JSON.stringify(candView.body.data.interviews[0])).not.toContain("Confidential salary hint");
    });

    test("Recruiter operator permissions & optional global library policy enforcement", async () => {
        // Authorized recruiter browses global library without answer keys
        const libOk = await request(app)
            .get("/api/v1/recruiter/assessments/library/questions")
            .set("Authorization", bearer(recruiterA));
        expect(libOk.status).toBe(200);
        expect(libOk.body.data).toHaveLength(1);
        expect(libOk.body.data[0].correctOptionIndex).toBeUndefined();
        expect(libOk.body.data[0].explanation).toBeUndefined();

        // Limited recruiter blocked by RBAC permission flags
        const libDenied = await request(app)
            .get("/api/v1/recruiter/assessments/library/questions")
            .set("Authorization", bearer(recruiterLimited));
        expect(libDenied.status).toBe(403);

        const qDenied = await request(app)
            .post("/api/v1/recruiter/assessments/questions")
            .set("Authorization", bearer(recruiterLimited))
            .send({ subject: "aws", topic: "S3", difficulty: "beginner", questionText: "What is S3?", options: ["Object", "Block", "DB", "DNS"], correctOptionIndex: 0, explanation: "Object store." });
        expect(qDenied.status).toBe(403);

        // Org Admin disables global library + enables publish approval policy
        const pol = await request(app)
            .patch("/api/v1/organization/policies")
            .set("Authorization", bearer(adminA))
            .send({ allowGlobalQuestionLibrary: false, requireOrgAdminPublishApproval: true, defaultPassingPercentage: 75 });
        expect(pol.status).toBe(200);
        expect(pol.body.data.policies.allowGlobalQuestionLibrary).toBe(false);

        // Recruiter now blocked from global library by org policy
        const libBlocked = await request(app)
            .get("/api/v1/recruiter/assessments/library/questions")
            .set("Authorization", bearer(recruiterA));
        expect(libBlocked.status).toBe(403);
        expect(libBlocked.body.error.code).toBe("GLOBAL_LIBRARY_DISABLED");

        // Create 5 approved questions (orgCreateAssessmentSchema enforces min 5 questions)
        const qIds = [String(globalQ._id)];
        for (let i = 2; i <= 5; i += 1) {
            const q = {
                _id: mockOid(), scope: "organization", organizationId: orgA._id, subject: "aws", category: "cloud_devops",
                topic: `Topic ${i}`, difficulty: "beginner", questionText: `AWS question ${i}?`,
                options: ["A", "B", "C", "D"], correctOptionIndex: 0, explanation: "Exp", status: "approved", source: "manual"
            };
            mockStore.questions.set(String(q._id), q);
            qIds.push(String(q._id));
        }

        // Recruiter blocked from publishing directly when approval policy enabled
        const pubBlocked = await request(app)
            .post("/api/v1/recruiter/assessments")
            .set("Authorization", bearer(recruiterA))
            .send({
                title: "Cloud Screen", subject: "aws", difficulty: "beginner",
                durationSeconds: 600, totalQuestions: 5, questionIds: qIds, status: "published"
            });
        expect(pubBlocked.status).toBe(403);
        expect(pubBlocked.body.error.code).toBe("ORG_ADMIN_APPROVAL_REQUIRED");

        // Draft creation by recruiter succeeds
        const draftOk = await request(app)
            .post("/api/v1/recruiter/assessments")
            .set("Authorization", bearer(recruiterA))
            .send({
                title: "Cloud Screen", subject: "aws", difficulty: "beginner",
                durationSeconds: 600, totalQuestions: 5, questionIds: qIds, status: "draft"
            });
        expect(draftOk.status).toBe(201);
        expect(draftOk.body.data.assessment.createdByRole).toBe("recruiter");
    });

    test("Org Admin updates all 6 recruiter permissions & reports/billing enforce strict RBAC", async () => {
        const permRes = await request(app)
            .patch(`/api/v1/organization/members/${recruiterLimited._id}/permissions`)
            .set("Authorization", bearer(adminA))
            .send({
                canManageJobs: true,
                canCreateQuestions: true,
                canBrowseGlobalLibrary: true,
                canAssignAssessments: true,
                canViewAssessmentResults: true,
                canManageOrgAssessments: false
            });
        expect(permRes.status).toBe(200);
        expect(permRes.body.data.member.permissions.canManageJobs).toBe(true);
        expect(permRes.body.data.member.permissions.canCreateQuestions).toBe(true);

        // Reports & billing RBAC
        expect((await request(app).get("/api/v1/recruiter/reports").set("Authorization", bearer(recruiterA))).status).toBe(200);
        expect((await request(app).get("/api/v1/recruiter/reports").set("Authorization", bearer(candidate1))).status).toBe(403);

        const orgRep = await request(app).get("/api/v1/organization/reports").set("Authorization", bearer(adminA));
        expect(orgRep.status).toBe(200);
        expect(orgRep.body.data.summary.totalJobs).toBe(1);
        expect((await request(app).get("/api/v1/organization/reports").set("Authorization", bearer(recruiterA))).status).toBe(403);

        const orgBill = await request(app).get("/api/v1/organization/billing").set("Authorization", bearer(adminA));
        expect(orgBill.status).toBe(200);
        expect(orgBill.body.data.billing.billingStatus).toBe("not_enforced");

        // Super Admin consolidated report across both orgs
        const superRep = await request(app).get("/api/v1/super-admin/reports/organizations").set("Authorization", bearer(superAdmin));
        expect(superRep.status).toBe(200);
        expect(superRep.body.data.organizations).toHaveLength(2);
        const beta = superRep.body.data.organizations.find((o) => o.name === "Beta Labs");
        expect(beta.hiredCount).toBe(1);
        expect((await request(app).get("/api/v1/super-admin/reports/organizations").set("Authorization", bearer(adminA))).status).toBe(403);
    });

    test("Legacy recruiter retains canManageJobs default; revocation takes effect immediately; Admin blocked from recruiter-only authoring APIs", async () => {
        const legacyRecruiter = {
            _id: mockOid(), fullName: "Legacy Rec", email: "legacy@acme.test", role: "recruiter", status: "active", tokenVersion: 0, organizationId: orgA._id
            // Intentionally NO `permissions` property (legacy DB document)
        };
        mockStore.users.set(String(legacyRecruiter._id), legacyRecruiter);

        const jobPayload = {
            title: "Senior Platform Engineer",
            description: "Own Kubernetes, Terraform, CI/CD, observability, and cloud reliability across AWS production workloads.",
            experienceLevel: "senior",
            employmentType: "full_time",
            workplaceType: "remote",
            location: "Bengaluru, India",
            requiredSkills: ["Kubernetes", "AWS"]
        };

        // Legacy recruiter allowed to create job via backward-compatible default
        const okCreate = await request(app)
            .post("/api/v1/jobs")
            .set("Authorization", bearer(legacyRecruiter))
            .send(jobPayload);
        expect(okCreate.status).toBe(201);

        // Org Admin revokes canManageJobs — takes effect immediately on next request
        const revoke = await request(app)
            .patch(`/api/v1/organization/members/${legacyRecruiter._id}/permissions`)
            .set("Authorization", bearer(adminA))
            .send({ canManageJobs: false });
        expect(revoke.status).toBe(200);

        const blockedCreate = await request(app)
            .post("/api/v1/jobs")
            .set("Authorization", bearer(legacyRecruiter))
            .send(jobPayload);
        expect(blockedCreate.status).toBe(403);
        expect(blockedCreate.body.error.code).toBe("PERMISSION_DENIED");

        // Org Admin retains full org job management permissions
        const adminCreate = await request(app)
            .post("/api/v1/jobs")
            .set("Authorization", bearer(adminA))
            .send(jobPayload);
        expect(adminCreate.status).toBe(201);

        // Org Admin CANNOT call recruiter-only assessment authoring endpoints
        expect((await request(app).get("/api/v1/recruiter/assessments/library/questions").set("Authorization", bearer(adminA))).status).toBe(403);
        expect((await request(app).post("/api/v1/recruiter/assessments/questions").set("Authorization", bearer(adminA)).send({
            subject: "aws", topic: "EC2", difficulty: "beginner", questionText: "What is EC2?", options: ["A", "B", "C", "D"], correctOptionIndex: 0, explanation: "Compute."
        })).status).toBe(403);
        expect((await request(app).post("/api/v1/recruiter/assessments").set("Authorization", bearer(adminA)).send({
            title: "Admin Blocked", subject: "aws", difficulty: "beginner", durationSeconds: 600, totalQuestions: 5, questionIds: [String(globalQ._id)]
        })).status).toBe(403);
    });

    test("Recruiter publishes independently when approval disabled; Org Admin approves draft when enabled; Org B strictly isolated", async () => {
        const qIds = [String(globalQ._id)];
        for (let i = 2; i <= 5; i += 1) {
            const q = {
                _id: mockOid(), scope: "organization", organizationId: orgA._id, subject: "aws", category: "cloud_devops",
                topic: `Topic ${i}`, difficulty: "beginner", questionText: `Unique AWS Q${i}?`,
                options: ["A", "B", "C", "D"], correctOptionIndex: 0, explanation: "Exp", status: "approved", source: "manual"
            };
            mockStore.questions.set(String(q._id), q);
            qIds.push(String(q._id));
        }

        // Default policy: requireOrgAdminPublishApproval is false -> recruiter publishes independently
        const pubOk = await request(app)
            .post("/api/v1/recruiter/assessments")
            .set("Authorization", bearer(recruiterA))
            .send({
                title: "Independent Publish", subject: "aws", difficulty: "beginner",
                durationSeconds: 600, totalQuestions: 5, questionIds: qIds, status: "published"
            });
        expect(pubOk.status).toBe(201);
        expect(pubOk.body.data.assessment.status).toBe("published");
        expect(pubOk.body.data.assessment.createdByRole).toBe("recruiter");

        // Enable approval policy -> recruiter saves draft, Org Admin approves publication
        await request(app)
            .patch("/api/v1/organization/policies")
            .set("Authorization", bearer(adminA))
            .send({ requireOrgAdminPublishApproval: true });

        const draft = await request(app)
            .post("/api/v1/recruiter/assessments")
            .set("Authorization", bearer(recruiterA))
            .send({
                title: "Needs Approval", subject: "aws", difficulty: "beginner",
                durationSeconds: 600, totalQuestions: 5, questionIds: qIds, status: "draft"
            });
        expect(draft.status).toBe(201);

        const adminApprove = await request(app)
            .patch(`/api/v1/organization/assessments/${draft.body.data.assessment._id}`)
            .set("Authorization", bearer(adminA))
            .send({ status: "published" });
        expect(adminApprove.status).toBe(200);
        expect(adminApprove.body.data.assessment.status).toBe("published");

        // Cross-org isolation: Org B Admin cannot see Org A's assessment or reports
        const adminB = { _id: mockOid(), fullName: "Beta Admin", email: "admin@beta.test", role: "admin", status: "active", tokenVersion: 0, organizationId: orgB._id };
        mockStore.users.set(String(adminB._id), adminB);

        const orgBAssessments = await request(app)
            .get("/api/v1/organization/assessments")
            .set("Authorization", bearer(adminB));
        expect(orgBAssessments.status).toBe(200);
        expect(orgBAssessments.body.data.assessments).toHaveLength(0);

        const orgBReport = await request(app)
            .get("/api/v1/organization/reports")
            .set("Authorization", bearer(adminB));
        expect(orgBReport.status).toBe(200);
        expect(orgBReport.body.data.summary.totalJobs).toBe(0);
        expect(orgBReport.body.data.summary.totalApplications).toBe(1); // Only Org B's appB
        expect(JSON.stringify(orgBReport.body)).not.toContain("Cloud Engineer");
        expect(JSON.stringify(orgBReport.body)).not.toContain("correctOptionIndex");
        expect(JSON.stringify(orgBReport.body)).not.toContain("Confidential");
    });
});
