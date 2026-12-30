const mongoose = require("mongoose");
const { AssessmentQuestion } = require("../src/models/AssessmentQuestion");
const { Assessment } = require("../src/models/Assessment");
const { AssessmentAttempt } = require("../src/models/AssessmentAttempt");
const { AssessmentAssignment } = require("../src/models/AssessmentAssignment");
const { User, DEFAULT_RECRUITER_PERMISSIONS } = require("../src/models/User");
const { requireRecruiterPermission, hasRecruiterPermission } = require("../src/middleware/requireRecruiterPermission");

describe("Multi-Tenant RBAC Assessment Phase 1: Schema Extensions & Permission Middleware", () => {
    test("AssessmentQuestion supports global (org=null) and organization (org required) scopes", async () => {
        const globalQ = new AssessmentQuestion({
            scope: "global",
            subject: "docker",
            topic: "Images",
            difficulty: "beginner",
            questionText: "Which command pulls a Docker image?",
            options: ["docker pull", "docker ps", "docker stop", "docker rm"],
            correctOptionIndex: 0,
            explanation: "docker pull downloads an image from a registry."
        });
        await expect(globalQ.validate()).resolves.toBeUndefined();
        expect(globalQ.organizationId).toBeNull();

        const orgMissingId = new AssessmentQuestion({
            scope: "organization",
            subject: "docker",
            topic: "Images",
            difficulty: "beginner",
            questionText: "Which command tags a Docker image?",
            options: ["docker tag", "docker ps", "docker stop", "docker rm"],
            correctOptionIndex: 0,
            explanation: "docker tag creates a target tag."
        });
        await expect(orgMissingId.validate()).rejects.toThrow(/organizationId/i);

        const orgValid = new AssessmentQuestion({
            scope: "organization",
            organizationId: new mongoose.Types.ObjectId(),
            subject: "docker",
            topic: "Images",
            difficulty: "beginner",
            questionText: "Which command tags a Docker image?",
            options: ["docker tag", "docker ps", "docker stop", "docker rm"],
            correctOptionIndex: 0,
            explanation: "docker tag creates a target tag."
        });
        await expect(orgValid.validate()).resolves.toBeUndefined();
    });

    test("Assessment enforces scope/organizationId and defaults visibility & totalMarks", async () => {
        const globalAssessment = new Assessment({
            title: "Global Python Check",
            subject: "python",
            difficulty: "intermediate",
            durationSeconds: 1200,
            totalQuestions: 10
        });
        await expect(globalAssessment.validate()).resolves.toBeUndefined();
        expect(globalAssessment.scope).toBe("global");
        expect(globalAssessment.visibility).toBe("public");
        expect(globalAssessment.totalMarks).toBe(10);

        const orgMissing = new Assessment({
            scope: "organization",
            title: "Org SQL Screening",
            subject: "sql",
            difficulty: "beginner",
            durationSeconds: 900,
            totalQuestions: 8
        });
        await expect(orgMissing.validate()).rejects.toThrow(/organizationId/i);

        const orgValid = new Assessment({
            scope: "organization",
            organizationId: new mongoose.Types.ObjectId(),
            createdByRole: "admin",
            title: "Org SQL Screening",
            subject: "sql",
            difficulty: "beginner",
            durationSeconds: 900,
            totalQuestions: 8,
            totalMarks: 40,
            status: "inactive"
        });
        await expect(orgValid.validate()).resolves.toBeUndefined();
        expect(orgValid.visibility).toBe("org_assigned");
        expect(orgValid.totalMarks).toBe(40);
    });

    test("AssessmentAttempt accepts optional organizationId and assignmentId", async () => {
        const attempt = new AssessmentAttempt({
            candidateId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            organizationId: new mongoose.Types.ObjectId(),
            assignmentId: new mongoose.Types.ObjectId(),
            startedAt: new Date(),
            expiresAt: new Date(Date.now() + 900000),
            totalQuestions: 1
        });
        await expect(attempt.validate()).resolves.toBeUndefined();
    });

    test("AssessmentAssignment validates deadline after availableFrom", async () => {
        const now = Date.now();
        const valid = new AssessmentAssignment({
            organizationId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            candidateId: new mongoose.Types.ObjectId(),
            assignedBy: new mongoose.Types.ObjectId(),
            assignedByRole: "admin",
            availableFrom: new Date(now),
            deadlineAt: new Date(now + 86400000)
        });
        await expect(valid.validate()).resolves.toBeUndefined();

        const badDeadline = new AssessmentAssignment({
            organizationId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            candidateId: new mongoose.Types.ObjectId(),
            assignedBy: new mongoose.Types.ObjectId(),
            assignedByRole: "recruiter",
            availableFrom: new Date(now + 86400000),
            deadlineAt: new Date(now)
        });
        await expect(badDeadline.validate()).rejects.toThrow(/deadlineAt/i);
    });

    test("User permissions default safely and requireRecruiterPermission enforces granular flags", () => {
        const legacyRec = { role: "recruiter" };
        expect(hasRecruiterPermission(legacyRec, "canAssignAssessments")).toBe(true);
        expect(hasRecruiterPermission(legacyRec, "canViewAssessmentResults")).toBe(true);
        expect(hasRecruiterPermission(legacyRec, "canManageOrgAssessments")).toBe(false);

        const orgAdmin = { role: "admin" };
        expect(hasRecruiterPermission(orgAdmin, "canManageOrgAssessments")).toBe(true);

        const restrictedRec = {
            role: "recruiter",
            permissions: { canAssignAssessments: false, canViewAssessmentResults: true, canManageOrgAssessments: false }
        };
        const mw = requireRecruiterPermission("canAssignAssessments");
        const denyNext = jest.fn();
        mw({ user: restrictedRec, id: "req-1" }, {}, denyNext);
        expect(denyNext).toHaveBeenCalledTimes(1);
        expect(denyNext.mock.calls[0][0].statusCode).toBe(403);

        const allowNext = jest.fn();
        mw({ user: orgAdmin, id: "req-2" }, {}, allowNext);
        expect(allowNext).toHaveBeenCalledWith();

        const u = new User({
            fullName: "Recruiter Test",
            email: "rec@example.test",
            passwordHash: "$2a$12$abcdefghijklmnopqrstuv123456789012345678901234567890",
            role: "recruiter",
            organizationId: new mongoose.Types.ObjectId()
        });
        expect(u.permissions.canAssignAssessments).toBe(DEFAULT_RECRUITER_PERMISSIONS.canAssignAssessments);
        expect(u.permissions.canManageOrgAssessments).toBe(false);
    });
});
