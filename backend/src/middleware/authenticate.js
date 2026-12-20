const { User } = require("../models/User");
const { Organization } = require("../models/Organization");
const { verifyAccessToken } = require("../utils/tokens");
const AppError = require("../utils/AppError");

function extractBearerToken(req) {
    const header = req.headers.authorization;
    if (!header || typeof header !== "string") return null;

    const parts = header.split(" ");
    if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1].trim()) {
        return null;
    }
    return parts[1].trim();
}

/**
 * Verifies the Bearer access token, loads the live user record from MongoDB,
 * validates account status, tokenVersion, and organization status (for admin/recruiter),
 * and attaches req.user (and req.organization when applicable).
 */
async function authenticate(req, _res, next) {
    const token = extractBearerToken(req);
    if (!token) {
        return next(AppError.unauthorized("Authentication token required", "UNAUTHORIZED"));
    }

    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub);
    if (!user) {
        return next(AppError.unauthorized("Account no longer exists", "UNAUTHORIZED"));
    }

    if (user.status !== "active") {
        return next(AppError.forbidden("Account is not active", "ACCOUNT_INACTIVE"));
    }

    if (user.tokenVersion !== payload.tv) {
        return next(AppError.unauthorized("Session has been revoked. Please log in again.", "TOKEN_REVOKED"));
    }

    if (user.role === "admin" || user.role === "recruiter") {
        if (!user.organizationId) {
            return next(AppError.forbidden("User is not linked to an organization", "ORGANIZATION_REQUIRED"));
        }

        const organization = await Organization.findById(user.organizationId).select("name slug companyEmail website industry status");
        if (!organization || organization.status !== "active") {
            return next(AppError.forbidden("Organization is not active", "ORGANIZATION_INACTIVE"));
        }

        req.organization = organization;
    }

    req.user = user;
    return next();
}

module.exports = authenticate;
