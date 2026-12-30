const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { Organization } = require("../models/Organization");
const { User } = require("../models/User");
const { Invitation } = require("../models/Invitation");
const { RefreshToken } = require("../models/RefreshToken");
const AppError = require("../utils/AppError");
const {
    hashToken,
    signAccessToken,
    signRefreshToken,
    verifyRefreshToken
} = require("../utils/tokens");
const { recordAuditLog, maskEmail } = require("./auditLog.service");

function getSaltRounds() {
    // Keep production/development strong while keeping unit tests fast
    return process.env.NODE_ENV === "test" ? 4 : 12;
}

let cachedDummyHash = null;
async function getDummyHash() {
    if (!cachedDummyHash) {
        cachedDummyHash = await bcrypt.hash("talentiq-dummy-timing-guard", getSaltRounds());
    }
    return cachedDummyHash;
}

function buildOrgSlug(name) {
    const base = String(name)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    const suffix = crypto.randomBytes(3).toString("hex");
    return `${base || "org"}-${suffix}`;
}

function sanitizeUser(user) {
    if (!user) return null;
    const raw = typeof user.toJSON === "function" ? user.toJSON() : { ...user };
    // Defense-in-depth: always strip sensitive/internal fields even if +passwordHash was selected
    delete raw.passwordHash;
    delete raw.tokenVersion;
    delete raw.__v;
    return raw;
}

async function issueSessionTokens(user, familyId) {
    const accessToken = signAccessToken(user);
    const refresh = signRefreshToken(user, familyId);

    await RefreshToken.create({
        userId: user._id,
        tokenHash: refresh.tokenHash,
        familyId: refresh.familyId,
        expiresAt: refresh.expiresAt
    });

    return { accessToken, refresh };
}

async function revokeFamily(familyId) {
    if (!familyId) return;
    await RefreshToken.updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );
}

async function revokeAllUserSessions(userId) {
    await Promise.all([
        RefreshToken.updateMany(
            { userId, revokedAt: null },
            { $set: { revokedAt: new Date() } }
        ),
        User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } })
    ]);
}

async function ensureActiveOrganization(user) {
    if (user.role !== "admin" && user.role !== "recruiter") {
        return null;
    }

    if (!user.organizationId) {
        throw AppError.forbidden("User is not linked to an organization", "ORGANIZATION_REQUIRED");
    }

    const organization = await Organization.findById(user.organizationId).select(
        "name slug companyEmail website industry status createdAt"
    );

    if (!organization || organization.status !== "active") {
        throw AppError.forbidden("Organization is not active", "ORGANIZATION_INACTIVE");
    }

    return organization;
}

async function registerCandidate(data) {
    const existing = await User.findOne({ email: data.email }).select("_id");
    if (existing) {
        throw AppError.conflict("An account with this email already exists", "EMAIL_EXISTS");
    }

    const passwordHash = await bcrypt.hash(data.password, getSaltRounds());

    const user = await User.create({
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        role: "candidate",
        organizationId: null,
        profile: data.profile || {}
    });

    const { accessToken, refresh } = await issueSessionTokens(user);

    return {
        user: sanitizeUser(user),
        organization: null,
        accessToken,
        refresh
    };
}

async function registerRecruiterWithOrganization(data) {
    const [existingUser, existingOrg] = await Promise.all([
        User.findOne({ email: data.email }).select("_id"),
        Organization.findOne({ companyEmail: data.organization.companyEmail }).select("_id")
    ]);

    if (existingUser) {
        throw AppError.conflict("An account with this email already exists", "EMAIL_EXISTS");
    }
    if (existingOrg) {
        throw AppError.conflict(
            "An organization with this company email already exists",
            "ORGANIZATION_EMAIL_EXISTS"
        );
    }

    const passwordHash = await bcrypt.hash(data.password, getSaltRounds());
    const session = await mongoose.startSession();
    let createdOrg = null;
    let createdUser = null;

    try {
        await session.withTransaction(async () => {
            const [org] = await Organization.create(
                [
                    {
                        name: data.organization.name,
                        slug: buildOrgSlug(data.organization.name),
                        companyEmail: data.organization.companyEmail,
                        website: data.organization.website || "",
                        industry: data.organization.industry || ""
                    }
                ],
                { session }
            );

            // Founding recruiter always receives the organization admin role
            const [user] = await User.create(
                [
                    {
                        fullName: data.fullName,
                        email: data.email,
                        passwordHash,
                        role: "admin",
                        organizationId: org._id,
                        profile: data.profile || {}
                    }
                ],
                { session }
            );

            createdOrg = org;
            createdUser = user;
        });
    } finally {
        await session.endSession();
    }

    const { accessToken, refresh } = await issueSessionTokens(createdUser);

    return {
        user: sanitizeUser(createdUser),
        organization: createdOrg.toJSON ? createdOrg.toJSON() : createdOrg,
        accessToken,
        refresh
    };
}

async function acceptInvitation(data) {
    const tokenHash = hashToken(data.token);
    const passwordHash = await bcrypt.hash(data.password, getSaltRounds());
    const session = await mongoose.startSession();

    let createdUser = null;
    let organization = null;

    try {
        await session.withTransaction(async () => {
            const invitation = await Invitation.findOne({ tokenHash }).session(session);
            if (!invitation || invitation.status !== "pending") {
                throw AppError.badRequest("Invalid or already used invitation token", undefined, "INVALID_INVITATION");
            }

            if (invitation.expiresAt.getTime() <= Date.now()) {
                invitation.status = "expired";
                await invitation.save({ session });
                throw AppError.badRequest("Invitation has expired", undefined, "INVITATION_EXPIRED");
            }

            const existingUser = await User.findOne({ email: invitation.email }).select("_id").session(session);
            if (existingUser) {
                throw AppError.conflict("An account with this email already exists", "EMAIL_EXISTS");
            }

            const org = await Organization.findById(invitation.organizationId).session(session);
            if (!org || org.status !== "active") {
                throw AppError.forbidden("Organization is not active", "ORGANIZATION_INACTIVE");
            }

            // Invited members always join as recruiter within the inviting organization
            const [user] = await User.create(
                [
                    {
                        fullName: data.fullName,
                        email: invitation.email,
                        passwordHash,
                        role: "recruiter",
                        organizationId: org._id,
                        profile: data.profile || {}
                    }
                ],
                { session }
            );

            invitation.status = "accepted";
            invitation.acceptedAt = new Date();
            await invitation.save({ session });

            createdUser = user;
            organization = org;
        });
    } finally {
        await session.endSession();
    }

    const { accessToken, refresh } = await issueSessionTokens(createdUser);

    return {
        user: sanitizeUser(createdUser),
        organization: organization.toJSON ? organization.toJSON() : organization,
        accessToken,
        refresh
    };
}

async function login({ email, password }) {
    const user = await User.findOne({ email }).select("+passwordHash");

    const hashToCompare = user ? user.passwordHash : await getDummyHash();
    const isPasswordValid = await bcrypt.compare(password, hashToCompare);

    if (!user || !isPasswordValid) {
        void recordAuditLog({
            actor: user || null,
            actorRole: user?.role || "anonymous",
            action: "auth.login_failed",
            category: "auth",
            targetType: "User",
            targetId: user ? user._id : "",
            severity: "warning",
            result: "failure",
            summary: "Failed login attempt",
            metadata: { maskedEmail: maskEmail(email) }
        });
        throw AppError.unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
    }

    if (user.status !== "active") {
        void recordAuditLog({
            actor: user,
            action: "auth.login_blocked_inactive",
            category: "security",
            targetType: "User",
            targetId: user._id,
            organizationId: user.organizationId || null,
            severity: "warning",
            result: "failure",
            summary: `Blocked login for ${user.status} account`,
            metadata: { accountStatus: user.status }
        });
        throw AppError.forbidden("Account is not active", "ACCOUNT_INACTIVE");
    }

    const organization = await ensureActiveOrganization(user);

    user.lastLoginAt = new Date();
    await user.save();

    const { accessToken, refresh } = await issueSessionTokens(user);

    void recordAuditLog({
        actor: user,
        action: "auth.login_succeeded",
        category: "auth",
        targetType: "User",
        targetId: user._id,
        organizationId: user.organizationId || null,
        severity: "info",
        result: "success",
        summary: `Successful login for ${user.role} account`
    });

    return {
        user: sanitizeUser(user),
        organization,
        accessToken,
        refresh
    };
}

async function refreshSession(rawRefreshToken) {
    if (!rawRefreshToken) {
        throw AppError.unauthorized("Refresh token required", "REFRESH_TOKEN_MISSING");
    }

    const payload = verifyRefreshToken(rawRefreshToken);
    const tokenHash = hashToken(rawRefreshToken);

    const existing = await RefreshToken.findOne({ tokenHash });
    if (!existing) {
        // Token signed with valid secret but unknown in DB: revoke family defensively
        await revokeFamily(payload.fid);
        throw AppError.unauthorized("Refresh token is invalid", "INVALID_REFRESH_TOKEN");
    }

    if (existing.revokedAt) {
        // Reuse of a previously rotated or revoked token — compromise signal
        await revokeFamily(existing.familyId);
        await User.updateOne({ _id: existing.userId }, { $inc: { tokenVersion: 1 } });
        throw AppError.unauthorized(
            "Refresh token reuse detected. All sessions have been revoked.",
            "REFRESH_TOKEN_REUSED"
        );
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
        await revokeFamily(existing.familyId);
        throw AppError.unauthorized("Refresh token has expired", "TOKEN_EXPIRED");
    }

    const user = await User.findById(payload.sub);
    if (!user) {
        await revokeFamily(existing.familyId);
        throw AppError.unauthorized("Account no longer exists", "UNAUTHORIZED");
    }

    if (user.status !== "active") {
        await revokeAllUserSessions(user._id);
        throw AppError.forbidden("Account is not active", "ACCOUNT_INACTIVE");
    }

    if (user.tokenVersion !== payload.tv) {
        await revokeFamily(existing.familyId);
        throw AppError.unauthorized("Session has been revoked", "TOKEN_REVOKED");
    }

    const organization = await ensureActiveOrganization(user);

    const nextRefresh = signRefreshToken(user, existing.familyId);
    const rotated = await RefreshToken.findOneAndUpdate(
        { _id: existing._id, revokedAt: null },
        {
            $set: {
                revokedAt: new Date(),
                replacedByTokenHash: nextRefresh.tokenHash
            }
        },
        { returnDocument: "after" }
    );

    if (!rotated) {
        await revokeFamily(existing.familyId);
        await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
        throw AppError.unauthorized(
            "Refresh token reuse detected. All sessions have been revoked.",
            "REFRESH_TOKEN_REUSED"
        );
    }

    await RefreshToken.create({
        userId: user._id,
        tokenHash: nextRefresh.tokenHash,
        familyId: nextRefresh.familyId,
        expiresAt: nextRefresh.expiresAt
    });

    const accessToken = signAccessToken(user);

    return {
        user: sanitizeUser(user),
        organization,
        accessToken,
        refresh: nextRefresh
    };
}

async function logout({ rawRefreshToken }) {
    if (!rawRefreshToken) {
        return;
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existing = await RefreshToken.findOne({ tokenHash });

    if (existing) {
        await revokeFamily(existing.familyId);
    }
}

async function getMe(user, organization = null) {
    return {
        user: sanitizeUser(user),
        organization: organization && organization.toJSON ? organization.toJSON() : organization
    };
}

async function updateProfile(user, data) {
    const updates = {};

    if (data.fullName !== undefined) {
        updates.fullName = data.fullName;
    }

    if (data.profile) {
        for (const [key, value] of Object.entries(data.profile)) {
            if (value !== undefined) {
                updates[`profile.${key}`] = value;
            }
        }
    }

    const updated = await User.findByIdAndUpdate(
        user._id,
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
        throw AppError.notFound("User not found");
    }

    return sanitizeUser(updated);
}

async function changePassword(user, { currentPassword, newPassword }) {
    const userWithPassword = await User.findById(user._id).select("+passwordHash");
    if (!userWithPassword) {
        throw AppError.notFound("User not found");
    }

    const matches = await bcrypt.compare(currentPassword, userWithPassword.passwordHash);
    if (!matches) {
        throw AppError.unauthorized("Current password is incorrect", "INVALID_CURRENT_PASSWORD");
    }

    userWithPassword.passwordHash = await bcrypt.hash(newPassword, getSaltRounds());
    userWithPassword.tokenVersion = (userWithPassword.tokenVersion || 0) + 1;
    await userWithPassword.save();

    void recordAuditLog({
        actor: userWithPassword,
        action: "auth.password_changed",
        category: "auth",
        targetType: "User",
        targetId: userWithPassword._id,
        organizationId: userWithPassword.organizationId || null,
        severity: "info",
        result: "success",
        summary: "User changed password and revoked prior sessions"
    });

    // Revoke all previously issued refresh tokens
    await RefreshToken.updateMany(
        { userId: userWithPassword._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );

    // Issue fresh session tokens for the current device
    const { accessToken, refresh } = await issueSessionTokens(userWithPassword);

    return {
        user: sanitizeUser(userWithPassword),
        accessToken,
        refresh
    };
}

module.exports = {
    registerCandidate,
    registerRecruiterWithOrganization,
    acceptInvitation,
    login,
    refreshSession,
    logout,
    getMe,
    updateProfile,
    changePassword,
    revokeAllUserSessions
};
