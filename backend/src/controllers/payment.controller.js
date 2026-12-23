const paymentService = require("../services/payment.service");
const { sendSuccess, sendCreated } = require("../utils/apiResponse");

async function getPlansAndSubscription(req, res) {
    const data = await paymentService.getPlansAndSubscription(req.user);
    return sendSuccess(res, { statusCode: 200, data });
}

async function createOrder(req, res) {
    const data = await paymentService.createOrder(req.user, req.body);
    return sendCreated(res, data, "Payment order created");
}

async function verifyPayment(req, res) {
    const data = await paymentService.verifyPayment(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: data.alreadyProcessed
            ? "Payment already verified"
            : "Payment verified and Premium activated",
        data
    });
}

async function recordFailure(req, res) {
    const data = await paymentService.recordCheckoutFailure(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Payment failure recorded",
        data
    });
}

async function handleWebhook(req, res) {
    const data = await paymentService.handleWebhook(req.body, req.headers);
    return sendSuccess(res, { statusCode: 200, data });
}

module.exports = {
    getPlansAndSubscription,
    createOrder,
    verifyPayment,
    recordFailure,
    handleWebhook
};
