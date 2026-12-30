const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema(
    {
        invoiceNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        paymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Payment",
            required: true,
            unique: true
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        organizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        billingScope: {
            type: String,
            enum: ["candidate", "organization"],
            default: "candidate"
        },
        // Explicitly distinguish payment receipts from statutory GST/tax invoices.
        documentType: {
            type: String,
            enum: ["payment_receipt", "tax_invoice"],
            default: "payment_receipt"
        },
        customerName: {
            type: String,
            trim: true,
            default: ""
        },
        customerEmail: {
            type: String,
            trim: true,
            default: ""
        },
        planId: {
            type: String,
            required: true,
            trim: true
        },
        planName: {
            type: String,
            trim: true,
            default: ""
        },
        paymentOrderId: {
            type: String,
            trim: true,
            default: ""
        },
        paymentReference: {
            type: String,
            trim: true,
            default: ""
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ""
        },
        originalAmountPaise: {
            type: Number,
            required: true,
            min: 0
        },
        discountAmountPaise: {
            type: Number,
            default: 0,
            min: 0
        },
        totalAmountPaise: {
            type: Number,
            required: true,
            min: 0
        },
        currency: {
            type: String,
            uppercase: true,
            default: "INR"
        },
        isTestMode: {
            type: Boolean,
            default: true
        },
        issuedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, ret) {
                delete ret.__v;
                return ret;
            }
        }
    }
);

invoiceSchema.index({ issuedAt: -1 });

const Invoice = mongoose.model("Invoice", invoiceSchema);

module.exports = { Invoice };
