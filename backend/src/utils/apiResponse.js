function sendSuccess(res, { statusCode = 200, data = null, message = undefined, meta = undefined } = {}) {
    const payload = { success: true };

    if (message !== undefined) payload.message = message;
    if (data !== null && data !== undefined) payload.data = data;
    if (meta !== undefined) payload.meta = meta;

    return res.status(statusCode).json(payload);
}

function sendCreated(res, data, message = "Created successfully") {
    return sendSuccess(res, { statusCode: 201, data, message });
}

function sendPaginated(res, { items, page, limit, total, message = undefined }) {
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, {
        statusCode: 200,
        data: items,
        message,
        meta: {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1
        }
    });
}

function sendError(res, { statusCode = 500, code = "INTERNAL_ERROR", message = "Internal server error", details = undefined, requestId = undefined, stack = undefined }) {
    const error = {
        code,
        message
    };

    if (details !== undefined) error.details = details;
    if (requestId !== undefined) error.requestId = requestId;
    if (stack !== undefined) error.stack = stack;

    return res.status(statusCode).json({
        success: false,
        error
    });
}

module.exports = {
    sendSuccess,
    sendCreated,
    sendPaginated,
    sendError
};
