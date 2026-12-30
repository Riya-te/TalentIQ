const AppError = require("../utils/AppError");
const { DEFAULT_RECRUITER_PERMISSIONS } = require("../models/User");
const { recordAuditLog } = require("./../services/auditLog.service");

const FALLBACK_RECRUITER_PERMISSIONS = {
    canManageJobs: true,
    canCreateQuestions: true,
    canBrowseGlobalLibrary: true,
    canAssignAssessments: true,
    canViewAssessmentResults: true,
    canManageOrgAssessments: false
};

function hasRecruiterPermission(user, permissionKey) {
    if (!user) return false;
    // Organization Admin always has full assessment permissions within their own org
    if (user.role === "admin") return true;
    if (user.role !== "recruiter") return false;

    const perms = user.permissions || {};
    if (typeof perms[permissionKey] === "boolean") {
        return perms[permissionKey];
    }
    const defaults = DEFAULT_RECRUITER_PERMISSIONS || FALLBACK_RECRUITER_PERMISSIONS;
    // Safe runtime defaults for legacy recruiter documents lacking `permissions`
    return Boolean(defaults[permissionKey]);
}

/**
 * Enforces Organization-Admin-configurable permissions for recruiters.
 * Logs denied attempts safely without sensitive payloads.
 */
function requireRecruiterPermission(permissionKey) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(AppError.unauthorized("Authentication required", "UNAUTHORIZED"));
        }

        if (hasRecruiterPermission(req.user, permissionKey)) {
            return next();
        }

        void recordAuditLog({
            actor: req.user,
            action: "authorization.recruiter_permission_denied",
            category: "security",
            targetType: "Permission",
            targetId: permissionKey,
            organizationId: req.user.organizationId || null,
            requestId: req.id || "",
            severity: "warning",
            result: "failure",
            summary: `Denied ${req.user.role} missing permission "${permissionKey}"`
        });

        return next(
            AppError.forbidden(
                `You do not have permission to perform this action (${permissionKey}).`,
                "PERMISSION_DENIED"
            )
        );
    };
}

module.exports = {
    requireRecruiterPermission,
    hasRecruiterPermission
};
