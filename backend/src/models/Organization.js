const mongoose = require("mongoose");

const ORGANIZATION_STATUSES = ["active", "suspended", "inactive"];

const organizationSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        companyEmail: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        website: {
            type: String,
            trim: true,
            default: ""
        },
        industry: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },
        status: {
            type: String,
            enum: ORGANIZATION_STATUSES,
            default: "active",
            index: true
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

const Organization = mongoose.model("Organization", organizationSchema);

module.exports = {
    Organization,
    ORGANIZATION_STATUSES
};
