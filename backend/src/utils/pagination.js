const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePagination(query = {}, options = {}) {
    const defaultLimit = options.defaultLimit || DEFAULT_LIMIT;
    const maxLimit = options.maxLimit || MAX_LIMIT;

    const rawPage = Number(query.page);
    const rawLimit = Number(query.limit);

    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : DEFAULT_PAGE;
    const limit = Number.isInteger(rawLimit) && rawLimit > 0
        ? Math.min(rawLimit, maxLimit)
        : defaultLimit;

    return {
        page,
        limit,
        skip: (page - 1) * limit
    };
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
    parsePagination,
    escapeRegex,
    DEFAULT_PAGE,
    DEFAULT_LIMIT,
    MAX_LIMIT
};
