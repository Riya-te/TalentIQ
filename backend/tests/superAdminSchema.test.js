process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";

const mongoose = require("mongoose");
const { User, USER_ROLES } = require("../src/models/User");
const { AuditLog } = require("../src/models/AuditLog");
const {
    candidateRegisterSchema,
    recruiterRegisterSchema,
    acceptInvitationSchema
} = require("../src/validators/auth.validator");
const { signAccessToken, verifyAccessToken } = require("../src/utils/tokens");
const authorize = require("../src/middleware/authorize");

describe("Super Admin real Mongoose schema, JWT, and registration guards", () => {
    test("User model exports super_admin alongside existing roles unchanged", () => {
        expect(USER_ROLES).toEqual(["super_admin", "admin", "recruiter", "candidate"]);
    });

    test("real User schema validates super_admin with organizationId=null and updated lastLoginAt", () => {
        const superAdmin = new User({
            fullName: "Platform Owner",
            email: "owner@talentiq.test",
            passwordHash: "$2a$12$abcdefghijklmnopqrstuv123456789012345678901234567890",
            role: "super_admin",
            organizationId: null,
            status: "active",
            lastLoginAt: new Date()
        });

        expect(superAdmin.validateSync()).toBeUndefined();
        expect(superAdmin.toJSON()).not.toHaveProperty("passwordHash");
        expect(superAdmin.toJSON()).not.toHaveProperty("tokenVersion");
    });

    test("real User schema still requires organizationId for admin and recruiter and rejects unknown roles", () => {
        const adminMissingOrg = new User({
            fullName: "Org Admin",
            email: "admin@talentiq.test",
            passwordHash: "$2a$12$abcdefghijklmnopqrstuv123456789012345678901234567890",
            role: "admin",
            organizationId: null
        });
        expect(adminMissingOrg.validateSync()?.errors?.organizationId).toBeDefined();

        const recruiterMissingOrg = new User({
            fullName: "Recruiter",
            email: "recruiter@talentiq.test",
            passwordHash: "$2a$12$abcdefghijklmnopqrstuv123456789012345678901234567890",
            role: "recruiter",
            organizationId: null
        });
        expect(recruiterMissingOrg.validateSync()?.errors?.organizationId).toBeDefined();

        const badRole = new User({
            fullName: "Bad Role",
            email: "bad@talentiq.test",
            passwordHash: "$2a$12$abcdefghijklmnopqrstuv123456789012345678901234567890",
            role: "platform_owner",
            organizationId: null
        });
        expect(badRole.validateSync()?.errors?.role).toBeDefined();
    });

    test("real AuditLog schema accepts actorRole super_admin", () => {
        const log = new AuditLog({
            actorId: new mongoose.Types.ObjectId(),
            actorRole: "super_admin",
            action: "user.status.updated",
            category: "user",
            summary: "Verified super_admin schema acceptance"
        });
        expect(log.validateSync()).toBeUndefined();
    });

    test("public registration schemas strictly reject role=super_admin injection", () => {
        const candAttempt = candidateRegisterSchema.safeParse({
            fullName: "Test Candidate",
            email: "cand@example.com",
            password: "StrongPassword1",
            role: "super_admin"
        });
        expect(candAttempt.success).toBe(false);

        const recAttempt = recruiterRegisterSchema.safeParse({
            fullName: "Test Recruiter",
            email: "rec@example.com",
            password: "StrongPassword1",
            role: "super_admin",
            organization: {
                name: "Test Org",
                companyEmail: "org@example.com"
            }
        });
        expect(recAttempt.success).toBe(false);

        const inviteAttempt = acceptInvitationSchema.safeParse({
            token: "0123456789abcdef0123",
            fullName: "Invited User",
            password: "StrongPassword1",
            role: "super_admin"
        });
        expect(inviteAttempt.success).toBe(false);
    });

    test("JWT access token preserves role=super_admin and authorize middleware enforces exclusivity", () => {
        const id = new mongoose.Types.ObjectId();
        const token = signAccessToken({
            _id: id,
            role: "super_admin",
            organizationId: null,
            tokenVersion: 0
        });
        const decoded = verifyAccessToken(token);
        expect(decoded.sub).toBe(String(id));
        expect(decoded.role).toBe("super_admin");
        expect(decoded.orgId).toBeNull();

        const guard = authorize("super_admin");

        const allowNext = jest.fn();
        guard({ user: { role: "super_admin" } }, {}, allowNext);
        expect(allowNext).toHaveBeenCalledWith();

        for (const role of ["admin", "recruiter", "candidate"]) {
            const denyNext = jest.fn();
            guard({ user: { role } }, {}, denyNext);
            expect(denyNext).toHaveBeenCalledTimes(1);
            expect(denyNext.mock.calls[0][0].statusCode).toBe(403);
        }
    });
});
