const AppError = require("../utils/AppError");

function authorize(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(AppError.unauthorized("Authentication required", "UNAUTHORIZED"));
        }

        if (!allowedRoles.includes(req.user.role)) {
            return next(
                AppError.forbidden("You do not have permission to perform this action", "FORBIDDEN")
            );
        }

        return next();
    };
}

module.exports = authorize;
