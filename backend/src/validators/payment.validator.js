const { z } = require("zod");
const { PURCHASABLE_PLAN_IDS } = require("../config/plans");

// .strict() rejects any client-supplied amount, currency, status, or userId
const createOrderSchema = z
    .object({
        planId: z
            .string()
            .trim()
            .toLowerCase()
            .refine((id) => PURCHASABLE_PLAN_IDS.includes(id), {
                message: "Selected subscription plan is invalid or not purchasable"
            }),
        couponCode: z
            .string()
            .trim()
            .toUpperCase()
            .min(6)
            .max(32)
            .optional()
    })
    .strict();

const verifyPaymentSchema = z
    .object({
        razorpay_order_id: z
            .string()
            .trim()
            .min(5, "Valid Razorpay order ID is required")
            .max(100),
        razorpay_payment_id: z
            .string()
            .trim()
            .min(5, "Valid Razorpay payment ID is required")
            .max(100),
        razorpay_signature: z
            .string()
            .trim()
            .min(16, "Valid Razorpay payment signature is required")
            .max(256)
    })
    .strict();

const recordFailureSchema = z
    .object({
        razorpay_order_id: z
            .string()
            .trim()
            .min(5, "Valid Razorpay order ID is required")
            .max(100),
        reason: z.string().trim().max(300).optional()
    })
    .strict();

module.exports = {
    createOrderSchema,
    verifyPaymentSchema,
    recordFailureSchema
};
