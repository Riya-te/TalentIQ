const AppError = require("../utils/AppError");
const { recordAuditLog } = require("../services/auditLog.service");

function authorize(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(AppError.unauthorized("Authentication required", "UNAUTHORIZED"));
        }

        if (!allowedRoles.includes(req.user.role)) {
            void recordAuditLog({
                actor: req.user,
                action: "authorization.denied",
                category: "security",
                targetType: "Route",
                targetId: `${req.method || ""} ${String(req.originalUrl || "").split("?")[0]}`.trim().slice(0, 120),
                organizationId: req.user.organizationId || null,
                requestId: req.id || "",
                severity: "warning",
                result: "failure",
                summary: `Denied ${req.user.role} access to restricted route`,
                metadata: { requiredRoles: allowedRoles.join(",") }
            });
            return next(
                AppError.forbidden("You do not have permission to perform this action", "FORBIDDEN")
            );
        }

        return next();
    };
}

module.exports = authorize;
