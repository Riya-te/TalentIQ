/**
 * Express 5-safe Zod 4 validation middleware.
 * Validates body, params, and query without mutating read-only req.query
 * (validated query values are stored on req.validatedQuery).
 */
function validate({ body, params, query } = {}) {
    return (req, _res, next) => {
        if (params) {
            const parsedParams = params.safeParse(req.params);
            if (!parsedParams.success) {
                return next(parsedParams.error);
            }
            req.params = parsedParams.data;
        }

        if (query) {
            const parsedQuery = query.safeParse(req.query);
            if (!parsedQuery.success) {
                return next(parsedQuery.error);
            }
            req.validatedQuery = parsedQuery.data;
        }

        if (body) {
            const parsedBody = body.safeParse(req.body ?? {});
            if (!parsedBody.success) {
                return next(parsedBody.error);
            }
            req.body = parsedBody.data;
        }

        return next();
    };
}

module.exports = validate;
