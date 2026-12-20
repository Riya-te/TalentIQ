process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars-long";
process.env.CLIENT_URL = "http://localhost:5173";

const mockMongoose = require("mongoose");

// Lightweight in-memory store backing Mongoose models for isolated HTTP tests
const mockStore = {
    orgs: new Map(),
    users: new Map(),
    invitations: new Map(),
    refreshTokens: new Map()
};

function mockNewOid() {
    return new mockMongoose.Types.ObjectId();
}

function mockSameVal(a, b) {
    if (a === b) return true;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return String(a) === String(b);
}

function mockMatchesQuery(doc, query = {}) {
    return Object.entries(query).every(([key, cond]) => {
        const val = doc[key];
        if (cond && typeof cond === "object" && !(cond instanceof mockMongoose.Types.ObjectId) && !(cond instanceof Date)) {
            if ("$gt" in cond) return val > cond.$gt;
            if ("$ne" in cond) return !mockSameVal(val, cond.$ne);
        }
        return mockSameVal(val, cond);
    });
}

function mockWrapDoc(map, raw, hiddenFields = []) {
    const doc = {
        ...raw,
        save: jest.fn(async function save() {
            const existing = map.get(String(doc._id)) || {};
            const next = { ...existing };
            for (const [k, v] of Object.entries(doc)) {
                if (typeof v !== "function") next[k] = v;
            }
            next.updatedAt = new Date();
            map.set(String(doc._id), next);
            return mockWrapDoc(map, next, hiddenFields);
        }),
        toJSON() {
            const copy = {};
            for (const [k, v] of Object.entries(doc)) {
                if (typeof v === "function") continue;
                if (hiddenFields.includes(k)) continue;
                copy[k] = v;
            }
            return copy;
        }
    };
    return doc;
}

function mockMakeQuery(result, map, hiddenFields) {
    let includeHidden = false;
    const resolve = () => {
        if (result === null || result === undefined) return null;
        if (Array.isArray(result)) {
            return result.map((item) => mockWrapDoc(map, item, includeHidden ? [] : hiddenFields));
        }
        return mockWrapDoc(map, result, includeHidden ? [] : hiddenFields);
    };
    const q = {
        select(fields) {
            if (typeof fields === "string" && hiddenFields.some((f) => fields.includes(`+${f}`))) {
                includeHidden = true;
            }
            return q;
        },
        session() {
            return q;
        },
        sort() {
            return q;
        },
        then(onFulfilled, onRejected) {
            return Promise.resolve(resolve()).then(onFulfilled, onRejected);
        }
    };
    return q;
}

function mockCreateRecord(map, data, defaults = {}, hiddenFields = []) {
    const _id = data._id || mockNewOid();
    const record = {
        ...defaults,
        ...data,
        _id,
        createdAt: new Date(),
        updatedAt: new Date()
    };
    map.set(String(_id), record);
    return mockWrapDoc(map, record, hiddenFields);
}

// Mock rate limiters so exhaustive auth tests aren't throttled by shared localhost IP
jest.mock("../src/middleware/rateLimiter", () => ({
    createLimiter: () => (_req, _res, next) => next(),
    createApiLimiter: () => (_req, _res, next) => next(),
    createAuthLimiter: () => (_req, _res, next) => next()
}));

jest.mock("../src/models/Organization", () => ({
    ORGANIZATION_STATUSES: ["active", "suspended", "inactive"],
    Organization: {
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.orgs.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.orgs,
                []
            )
        ),
        findById: jest.fn((id) => mockMakeQuery(mockStore.orgs.get(String(id)) || null, mockStore.orgs, [])),
        findByIdAndUpdate: jest.fn((id, update) => {
            const doc = mockStore.orgs.get(String(id));
            if (!doc) return mockMakeQuery(null, mockStore.orgs, []);
            const next = { ...doc, ...(update.$set || {}), updatedAt: new Date() };
            mockStore.orgs.set(String(id), next);
            return mockMakeQuery(next, mockStore.orgs, []);
        }),
        create: jest.fn(async (input) => {
            if (Array.isArray(input)) {
                return input.map((d) => mockCreateRecord(mockStore.orgs, d, { status: "active", website: "", industry: "" }));
            }
            return mockCreateRecord(mockStore.orgs, input, { status: "active", website: "", industry: "" });
        })
    }
}));

jest.mock("../src/models/User", () => ({
    USER_ROLES: ["admin", "recruiter", "candidate"],
    USER_STATUSES: ["active", "suspended", "inactive"],
    User: {
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.users.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.users,
                ["passwordHash", "tokenVersion"]
            )
        ),
        find: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.users.values()].filter((d) => mockMatchesQuery(d, q)),
                mockStore.users,
                ["passwordHash", "tokenVersion"]
            )
        ),
        findById: jest.fn((id) => mockMakeQuery(mockStore.users.get(String(id)) || null, mockStore.users, ["passwordHash", "tokenVersion"])),
        countDocuments: jest.fn(async (q) => [...mockStore.users.values()].filter((d) => mockMatchesQuery(d, q)).length),
        updateOne: jest.fn(async (q, update) => {
            const doc = [...mockStore.users.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return { modifiedCount: 0 };
            const next = { ...doc, ...(update.$set || {}) };
            if (update.$inc?.tokenVersion) next.tokenVersion = (next.tokenVersion || 0) + update.$inc.tokenVersion;
            mockStore.users.set(String(doc._id), next);
            return { modifiedCount: 1 };
        }),
        findByIdAndUpdate: jest.fn((id, update) => {
            const doc = mockStore.users.get(String(id));
            if (!doc) return mockMakeQuery(null, mockStore.users, ["passwordHash", "tokenVersion"]);
            const next = { ...doc, profile: { ...(doc.profile || {}) } };
            for (const [k, v] of Object.entries(update.$set || {})) {
                if (k.startsWith("profile.")) next.profile[k.slice(8)] = v;
                else next[k] = v;
            }
            if (update.$inc?.tokenVersion) next.tokenVersion = (next.tokenVersion || 0) + update.$inc.tokenVersion;
            mockStore.users.set(String(id), next);
            return mockMakeQuery(next, mockStore.users, ["passwordHash", "tokenVersion"]);
        }),
        findOneAndUpdate: jest.fn((q, update) => {
            const doc = [...mockStore.users.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return mockMakeQuery(null, mockStore.users, ["passwordHash", "tokenVersion"]);
            const next = { ...doc, ...(update.$set || {}) };
            if (update.$inc?.tokenVersion) next.tokenVersion = (next.tokenVersion || 0) + update.$inc.tokenVersion;
            mockStore.users.set(String(doc._id), next);
            return mockMakeQuery(next, mockStore.users, ["passwordHash", "tokenVersion"]);
        }),
        create: jest.fn(async (input) => {
            const defaults = { status: "active", tokenVersion: 0, profile: {}, organizationId: null, lastLoginAt: null };
            if (Array.isArray(input)) {
                return input.map((d) => mockCreateRecord(mockStore.users, d, defaults, ["passwordHash", "tokenVersion"]));
            }
            return mockCreateRecord(mockStore.users, input, defaults, ["passwordHash", "tokenVersion"]);
        })
    }
}));

jest.mock("../src/models/Invitation", () => ({
    INVITATION_STATUSES: ["pending", "accepted", "revoked", "expired"],
    Invitation: {
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.invitations.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.invitations,
                ["tokenHash"]
            )
        ),
        find: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.invitations.values()].filter((d) => mockMatchesQuery(d, q)),
                mockStore.invitations,
                ["tokenHash"]
            )
        ),
        findOneAndUpdate: jest.fn((q, update) => {
            const doc = [...mockStore.invitations.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return mockMakeQuery(null, mockStore.invitations, ["tokenHash"]);
            const next = { ...doc, ...(update.$set || {}) };
            mockStore.invitations.set(String(doc._id), next);
            return mockMakeQuery(next, mockStore.invitations, ["tokenHash"]);
        }),
        create: jest.fn(async (data) =>
            mockCreateRecord(mockStore.invitations, data, { status: "pending", role: "recruiter", acceptedAt: null }, ["tokenHash"])
        )
    }
}));

jest.mock("../src/models/RefreshToken", () => ({
    RefreshToken: {
        findOne: jest.fn((q) =>
            mockMakeQuery(
                [...mockStore.refreshTokens.values()].find((d) => mockMatchesQuery(d, q)) || null,
                mockStore.refreshTokens,
                []
            )
        ),
        findOneAndUpdate: jest.fn((q, update) => {
            const doc = [...mockStore.refreshTokens.values()].find((d) => mockMatchesQuery(d, q));
            if (!doc) return mockMakeQuery(null, mockStore.refreshTokens, []);
            const next = { ...doc, ...(update.$set || {}) };
            mockStore.refreshTokens.set(String(doc._id), next);
            return mockMakeQuery(next, mockStore.refreshTokens, []);
        }),
        updateMany: jest.fn(async (q, update) => {
            let modifiedCount = 0;
            for (const [id, doc] of mockStore.refreshTokens.entries()) {
                if (mockMatchesQuery(doc, q)) {
                    mockStore.refreshTokens.set(id, { ...doc, ...(update.$set || {}) });
                    modifiedCount += 1;
                }
            }
            return { modifiedCount };
        }),
        create: jest.fn(async (data) =>
            mockCreateRecord(mockStore.refreshTokens, data, { revokedAt: null, replacedByTokenHash: null })
        )
    }
}));

const request = require("supertest");
const bcrypt = require("bcryptjs");
const app = require("../src/app");
const { REFRESH_COOKIE_NAME } = require("../src/utils/tokens");
const { assertCanAccessUser } = require("../src/utils/tenant");

function extractRefreshCookie(setCookieHeader) {
    const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
    const match = cookies.find((c) => typeof c === "string" && c.startsWith(`${REFRESH_COOKIE_NAME}=`));
    if (!match) return null;
    return match.split(";")[0];
}

describe("Phase 2: Authentication, Multi-Tenancy & RBAC", () => {
    const mockSession = {
        withTransaction: jest.fn(async (fn) => fn()),
        endSession: jest.fn(async () => {})
    };

    beforeEach(() => {
        mockStore.orgs.clear();
        mockStore.users.clear();
        mockStore.invitations.clear();
        mockStore.refreshTokens.clear();
        jest.spyOn(mockMongoose, "startSession").mockResolvedValue(mockSession);
        mockSession.withTransaction.mockClear();
        mockSession.endSession.mockClear();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    async function registerCandidate(overrides = {}) {
        return request(app)
            .post("/api/v1/auth/register/candidate")
            .send({
                fullName: "Ada Lovelace",
                email: "ada@example.com",
                password: "Password123",
                ...overrides
            });
    }

    async function registerOrgAdmin(overrides = {}) {
        return request(app)
            .post("/api/v1/auth/register/recruiter")
            .send({
                fullName: "Grace Hopper",
                email: "grace@acme.test",
                password: "Password123",
                organization: {
                    name: "Acme Corp",
                    companyEmail: "hiring@acme.test",
                    industry: "Software"
                },
                ...overrides
            });
    }

    test("candidate registration hashes password, hides passwordHash, sets HttpOnly cookie", async () => {
        const res = await registerCandidate();

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.user.role).toBe("candidate");
        expect(res.body.data.user.organizationId).toBeNull();
        expect(res.body.data.user.passwordHash).toBeUndefined();
        expect(res.body.data.accessToken).toBeTruthy();

        const setCookie = res.headers["set-cookie"] || [];
        expect(setCookie.some((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`) && /HttpOnly/i.test(c))).toBe(true);

        const stored = [...mockStore.users.values()][0];
        expect(stored.passwordHash).not.toBe("Password123");
        expect(await bcrypt.compare("Password123", stored.passwordHash)).toBe(true);
    });

    test("rejects arbitrary role or organizationId injection during registration", async () => {
        const candRes = await registerCandidate({ role: "admin" });
        expect(candRes.status).toBe(400);
        expect(candRes.body.error.code).toBe("VALIDATION_ERROR");

        const recRes = await registerOrgAdmin({ role: "admin", organizationId: mockNewOid().toString() });
        expect(recRes.status).toBe(400);
        expect(recRes.body.error.code).toBe("VALIDATION_ERROR");
    });

    test("recruiter registration runs in a transaction and grants initial user admin role", async () => {
        const res = await registerOrgAdmin();

        expect(res.status).toBe(201);
        expect(mockSession.withTransaction).toHaveBeenCalledTimes(1);
        expect(mockSession.endSession).toHaveBeenCalledTimes(1);
        expect(res.body.data.user.role).toBe("admin");
        expect(res.body.data.user.organizationId).toBe(res.body.data.organization._id.toString());
        expect(res.body.data.organization.name).toBe("Acme Corp");
    });

    test("rejects duplicate email registration with 409", async () => {
        await registerCandidate();
        const dup = await registerCandidate();

        expect(dup.status).toBe(409);
        expect(dup.body.error.code).toBe("EMAIL_EXISTS");
    });

    test("login succeeds with valid credentials and returns generic error on invalid credentials", async () => {
        await registerCandidate();

        const ok = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: "ada@example.com", password: "Password123" });
        expect(ok.status).toBe(200);
        expect(ok.body.data.accessToken).toBeTruthy();
        expect(ok.body.data.user.passwordHash).toBeUndefined();

        const wrongPass = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: "ada@example.com", password: "WrongPassword1" });
        const unknownEmail = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: "nobody@example.com", password: "Password123" });

        expect(wrongPass.status).toBe(401);
        expect(unknownEmail.status).toBe(401);
        expect(wrongPass.body.error.message).toBe(unknownEmail.body.error.message);
    });

    test("login blocks suspended accounts", async () => {
        await registerCandidate();
        const user = [...mockStore.users.values()][0];
        mockStore.users.set(String(user._id), { ...user, status: "suspended" });

        const res = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: "ada@example.com", password: "Password123" });

        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("ACCOUNT_INACTIVE");
    });

    test("access token validation enforces Bearer token, rejects refresh token, and checks tokenVersion", async () => {
        const reg = await registerCandidate();
        const accessToken = reg.body.data.accessToken;
        const rtCookie = extractRefreshCookie(reg.headers["set-cookie"]);
        const rawRt = rtCookie.split("=")[1];

        const noToken = await request(app).get("/api/v1/auth/me");
        expect(noToken.status).toBe(401);

        const refreshAsBearer = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${rawRt}`);
        expect(refreshAsBearer.status).toBe(401);

        const valid = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${accessToken}`);
        expect(valid.status).toBe(200);
        expect(valid.body.data.user.email).toBe("ada@example.com");

        // Bump tokenVersion -> existing access token must immediately fail
        const user = [...mockStore.users.values()][0];
        mockStore.users.set(String(user._id), { ...user, tokenVersion: user.tokenVersion + 1 });

        const revoked = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${accessToken}`);
        expect(revoked.status).toBe(401);
        expect(revoked.body.error.code).toBe("TOKEN_REVOKED");
    });

    test("refresh token rotates and detects token reuse by revoking the session family", async () => {
        const reg = await registerCandidate();
        const firstCookie = extractRefreshCookie(reg.headers["set-cookie"]);

        const rotated = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", firstCookie);

        expect(rotated.status).toBe(200);
        expect(rotated.body.data.accessToken).toBeTruthy();
        const secondCookie = extractRefreshCookie(rotated.headers["set-cookie"]);
        expect(secondCookie).not.toBe(firstCookie);

        // Replay the already-rotated first token -> compromise detected
        const reuse = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", firstCookie);

        expect(reuse.status).toBe(401);
        expect(reuse.body.error.code).toBe("REFRESH_TOKEN_REUSED");

        // Even the second token in the same family must now be invalid
        const afterReuse = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", secondCookie);

        expect(afterReuse.status).toBe(401);
    });

    test("CSRF protection rejects foreign Origin on refresh and logout", async () => {
        const reg = await registerCandidate();
        const rtCookie = extractRefreshCookie(reg.headers["set-cookie"]);

        const badRefresh = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "https://evil.example.com")
            .set("Cookie", rtCookie);
        expect(badRefresh.status).toBe(403);
        expect(badRefresh.body.error.code).toBe("CSRF_REJECTED");

        const badLogout = await request(app)
            .post("/api/v1/auth/logout")
            .set("Origin", "https://evil.example.com")
            .set("Cookie", rtCookie);
        expect(badLogout.status).toBe(403);
        expect(badLogout.body.error.code).toBe("CSRF_REJECTED");
    });

    test("logout revokes refresh token and clears cookie", async () => {
        const reg = await registerCandidate();
        const rtCookie = extractRefreshCookie(reg.headers["set-cookie"]);

        const out = await request(app)
            .post("/api/v1/auth/logout")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", rtCookie);
        expect(out.status).toBe(200);
        expect(out.headers["set-cookie"].some((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=;`))).toBe(true);

        const refreshAfterLogout = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", rtCookie);
        expect(refreshAfterLogout.status).toBe(401);
    });

    test("change-password revokes old tokens and issues fresh tokens", async () => {
        const reg = await registerCandidate();
        const oldAccess = reg.body.data.accessToken;
        const oldCookie = extractRefreshCookie(reg.headers["set-cookie"]);

        const changed = await request(app)
            .patch("/api/v1/auth/change-password")
            .set("Authorization", `Bearer ${oldAccess}`)
            .send({ currentPassword: "Password123", newPassword: "NewPassword456" });

        expect(changed.status).toBe(200);
        const newAccess = changed.body.data.accessToken;

        const oldMe = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${oldAccess}`);
        expect(oldMe.status).toBe(401);

        const newMe = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${newAccess}`);
        expect(newMe.status).toBe(200);

        const oldRefresh = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", oldCookie);
        expect(oldRefresh.status).toBe(401);
    });

    test("RBAC, recruiter invitation flow, and cross-organization isolation", async () => {
        // Org A admin
        const orgARes = await registerOrgAdmin();
        const orgAAdminToken = orgARes.body.data.accessToken;

        // Org B admin
        const orgBRes = await registerOrgAdmin({
            fullName: "Alan Turing",
            email: "alan@beta.test",
            organization: {
                name: "Beta Labs",
                companyEmail: "hiring@beta.test"
            }
        });
        const orgBAdminToken = orgBRes.body.data.accessToken;
        const orgBAdminId = orgBRes.body.data.user._id.toString();

        // Candidate cannot access organization management routes
        const candRes = await registerCandidate();
        const candToken = candRes.body.data.accessToken;
        const candAccessOrg = await request(app)
            .get("/api/v1/organization/members")
            .set("Authorization", `Bearer ${candToken}`);
        expect(candAccessOrg.status).toBe(403);

        // Org A admin invites a recruiter
        const inviteRes = await request(app)
            .post("/api/v1/organization/invitations")
            .set("Authorization", `Bearer ${orgAAdminToken}`)
            .send({ email: "recruiter@acme.test" });
        expect(inviteRes.status).toBe(201);
        const inviteToken = inviteRes.body.data.invitationToken;

        // Invited user accepts and becomes recruiter inside Org A
        const acceptRes = await request(app)
            .post("/api/v1/auth/accept-invitation")
            .send({
                token: inviteToken,
                fullName: "Recruiter One",
                password: "Password123"
            });
        expect(acceptRes.status).toBe(201);
        expect(acceptRes.body.data.user.role).toBe("recruiter");
        expect(acceptRes.body.data.user.organizationId).toBe(orgARes.body.data.organization._id.toString());

        // Recruiter cannot perform admin-only org management
        const recAccessOrg = await request(app)
            .get("/api/v1/organization/members")
            .set("Authorization", `Bearer ${acceptRes.body.data.accessToken}`);
        expect(recAccessOrg.status).toBe(403);

        // Org A admin cannot read Org B's admin member (cross-tenant isolation)
        const crossRead = await request(app)
            .get(`/api/v1/organization/members/${orgBAdminId}`)
            .set("Authorization", `Bearer ${orgAAdminToken}`);
        expect(crossRead.status).toBe(404);

        // Org A admin listMembers only returns Org A users
        const listA = await request(app)
            .get("/api/v1/organization/members")
            .set("Authorization", `Bearer ${orgAAdminToken}`);
        expect(listA.status).toBe(200);
        expect(listA.body.data.members.every((m) => m.organizationId.toString() === orgARes.body.data.organization._id.toString())).toBe(true);

        // Org B admin cannot revoke Org A's invitation
        const inviteId = inviteRes.body.data.invitation._id.toString();
        const crossRevoke = await request(app)
            .delete(`/api/v1/organization/invitations/${inviteId}`)
            .set("Authorization", `Bearer ${orgBAdminToken}`);
        expect(crossRevoke.status).toBe(404);
    });

    test("candidate account isolation blocks profile privilege escalation and cross-user access", async () => {
        const candA = await registerCandidate({ email: "a@example.com" });
        const candB = await registerCandidate({ email: "b@example.com" });

        const badUpdate = await request(app)
            .patch("/api/v1/auth/me")
            .set("Authorization", `Bearer ${candA.body.data.accessToken}`)
            .send({ fullName: "Hacker", role: "admin" });
        expect(badUpdate.status).toBe(400);

        const goodUpdate = await request(app)
            .patch("/api/v1/auth/me")
            .set("Authorization", `Bearer ${candA.body.data.accessToken}`)
            .send({ profile: { headline: "Backend Engineer" } });
        expect(goodUpdate.status).toBe(200);
        expect(goodUpdate.body.data.user.profile.headline).toBe("Backend Engineer");

        expect(() => assertCanAccessUser(candA.body.data.user, candA.body.data.user)).not.toThrow();
        expect(() => assertCanAccessUser(candA.body.data.user, candB.body.data.user)).toThrow(/permission/i);
    });

    test("regression: real User schema strips tokenVersion, passwordHash, and __v on toJSON/toObject while keeping tokenVersion internally", () => {
        const { User: RealUser } = jest.requireActual("../src/models/User");
        const doc = new RealUser({
            fullName: "Schema Check",
            email: "schema@example.com",
            passwordHash: "$2b$10$examplehashvalue",
            role: "candidate",
            tokenVersion: 3
        });

        expect(doc.tokenVersion).toBe(3);

        const asJson = doc.toJSON();
        expect(asJson.tokenVersion).toBeUndefined();
        expect(asJson.passwordHash).toBeUndefined();
        expect(asJson.__v).toBeUndefined();

        const asObj = doc.toObject();
        expect(asObj.tokenVersion).toBeUndefined();
        expect(asObj.passwordHash).toBeUndefined();
        expect(asObj.__v).toBeUndefined();
    });

    test("regression: tokenVersion, passwordHash, and tokenHash are hidden across all auth and organization responses", async () => {
        const assertNoInternalFields = (payload) => {
            const serialized = JSON.stringify(payload);
            expect(serialized).not.toMatch(/"tokenVersion"\s*:/);
            expect(serialized).not.toMatch(/"passwordHash"\s*:/);
            expect(serialized).not.toMatch(/"tokenHash"\s*:/);
        };

        const candReg = await registerCandidate({ email: "sec@example.com" });
        assertNoInternalFields(candReg.body);

        const orgReg = await registerOrgAdmin({
            email: "sec-admin@acme.test",
            organization: { name: "Sec Org", companyEmail: "sec@acme.test" }
        });
        assertNoInternalFields(orgReg.body);

        const loginRes = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: "sec@example.com", password: "Password123" });
        assertNoInternalFields(loginRes.body);
        const cookie = extractRefreshCookie(loginRes.headers["set-cookie"]);

        const meRes = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
        assertNoInternalFields(meRes.body);

        const refreshRes = await request(app)
            .post("/api/v1/auth/refresh")
            .set("Origin", "http://localhost:5173")
            .set("Cookie", cookie);
        assertNoInternalFields(refreshRes.body);

        const chgRes = await request(app)
            .patch("/api/v1/auth/change-password")
            .set("Authorization", `Bearer ${refreshRes.body.data.accessToken}`)
            .send({ currentPassword: "Password123", newPassword: "NewPassword789" });
        assertNoInternalFields(chgRes.body);

        const membersRes = await request(app)
            .get("/api/v1/organization/members")
            .set("Authorization", `Bearer ${orgReg.body.data.accessToken}`);
        expect(membersRes.status).toBe(200);
        assertNoInternalFields(membersRes.body);

        // Confirm internal tokenVersion revocation still rejects the previous access token
        const revokedMe = await request(app)
            .get("/api/v1/auth/me")
            .set("Authorization", `Bearer ${refreshRes.body.data.accessToken}`);
        expect(revokedMe.status).toBe(401);
        expect(revokedMe.body.error.code).toBe("TOKEN_REVOKED");
    });
});
