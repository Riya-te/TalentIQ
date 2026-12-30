const mongoose = require("mongoose");

const EXPENSE_CATEGORIES = [
    "hosting",
    "database",
    "ai_api",
    "ml_service",
    "storage",
    "payment_fees",
    "domain",
    "other"
];

const EXPENSE_ENTRY_SOURCES = ["manual", "imported"];

const expenseSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 160
        },
        category: {
            type: String,
            enum: EXPENSE_CATEGORIES,
            required: true,
            index: true
        },
        amountPaise: {
            type: Number,
            required: true,
            min: 0
        },
        currency: {
            type: String,
            uppercase: true,
            trim: true,
            default: "INR"
        },
        periodMonth: {
            type: String, // YYYY-MM
            required: true,
            match: /^\d{4}-\d{2}$/,
            index: true
        },
        isEstimated: {
            type: Boolean,
            default: true
        },
        entrySource: {
            type: String,
            enum: EXPENSE_ENTRY_SOURCES,
            default: "manual"
        },
        pricingSource: {
            type: String,
            trim: true,
            maxlength: 200,
            default: ""
        },
        pricingEffectiveDate: {
            type: String,
            trim: true,
            match: /^(\d{4}-\d{2}-\d{2})?$/,
            default: ""
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },
        recordedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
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

expenseSchema.index({ periodMonth: -1, createdAt: -1 });

const Expense = mongoose.model("Expense", expenseSchema);

module.exports = {
    Expense,
    EXPENSE_CATEGORIES,
    EXPENSE_ENTRY_SOURCES
};
