const AppError = require("./AppError");

function isTenantMember(user) {
    return Boolean(user && (user.role === "admin" || user.role === "recruiter"));
}

function requireOrganizationId(user) {
    if (!isTenantMember(user) || !user.organizationId) {
        throw AppError.forbidden("Organization context is required", "ORGANIZATION_REQUIRED");
    }
    return String(user.organizationId);
}

/**
 * Returns a MongoDB query filter scoped to the authenticated admin/recruiter's organization.
 * Never reads organizationId from req.body, req.params, or req.query.
 */
function scopeToOrganization(user, filter = {}) {
    const organizationId = requireOrganizationId(user);
    return {
        ...filter,
        organizationId
    };
}

/**
 * Ensures a resource belongs to the authenticated admin/recruiter's organization.
 * Throws 404 by default to avoid leaking cross-tenant resource existence.
 */
function assertSameOrganization(user, resourceOrganizationId, options = {}) {
    const { notFoundMessage = "Resource not found", asForbidden = false } = options;
    const userOrgId = requireOrganizationId(user);
    const targetOrgId = resourceOrganizationId ? String(resourceOrganizationId) : null;

    if (!targetOrgId || targetOrgId !== userOrgId) {
        throw asForbidden
            ? AppError.forbidden("Cross-organization access denied", "CROSS_TENANT_ACCESS_DENIED")
            : AppError.notFound(notFoundMessage, "NOT_FOUND");
    }
}

/**
 * Ensures a candidate can only access their own account/profile,
 * while an org admin can access only users within their own organization.
 */
function assertCanAccessUser(actor, targetUser) {
    if (!actor || !targetUser) {
        throw AppError.forbidden("Access denied", "FORBIDDEN");
    }

    if (String(actor._id) === String(targetUser._id)) {
        return;
    }

    if (actor.role === "admin" && targetUser.organizationId) {
        assertSameOrganization(actor, targetUser.organizationId, { asForbidden: true });
        return;
    }

    throw AppError.forbidden("You do not have permission to access this user", "FORBIDDEN");
}

module.exports = {
    isTenantMember,
    requireOrganizationId,
    scopeToOrganization,
    assertSameOrganization,
    assertCanAccessUser
};
