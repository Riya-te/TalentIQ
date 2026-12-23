const express = require("express");
const { rateLimit } = require("express-rate-limit");
const paymentController = require("../controllers/payment.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    createOrderSchema,
    verifyPaymentSchema,
    recordFailureSchema
} = require("../validators/payment.validator");

const router = express.Router();

const paymentActionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?._id ? `pay:${String(req.user._id)}` : "pay:anon"),
    message: {
        success: false,
        error: {
            code: "PAYMENT_RATE_LIMITED",
            message: "Too many payment attempts. Please wait a few minutes and try again."
        }
    }
});

// Candidate-only payment & subscription endpoints.
// Note: POST /api/v1/payments/webhook is mounted with express.raw() in src/app.js
// BEFORE express.json() so HMAC-SHA256 verification uses unmodified raw bytes.
router.use(authenticate, authorize("candidate"));

router.get("/plans", paymentController.getPlansAndSubscription);

router.post(
    "/create-order",
    paymentActionLimiter,
    validate({ body: createOrderSchema }),
    paymentController.createOrder
);

router.post(
    "/verify",
    paymentActionLimiter,
    validate({ body: verifyPaymentSchema }),
    paymentController.verifyPayment
);

router.post(
    "/failure",
    paymentActionLimiter,
    validate({ body: recordFailureSchema }),
    paymentController.recordFailure
);

module.exports = router;
