const AppError = require("../utils/AppError");

function notFound(req, _res, next) {
    next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, "ROUTE_NOT_FOUND"));
}

module.exports = notFound;
