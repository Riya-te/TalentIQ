/**
 * One-time CLI script to provision a platform Super Admin account securely.
 * Never exposes public registration for super_admin and never hardcodes credentials.
 *
 * Usage:
 *   $env:SUPER_ADMIN_EMAIL="owner@talentiq.example"
 *   $env:SUPER_ADMIN_NAME="Platform Owner"
 *   $env:SUPER_ADMIN_PASSWORD="<strong-password>"
 *   node backend/src/scripts/seedSuperAdmin.js
 */
const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");

dotenv.config({
    path: path.resolve(__dirname, "../../.env"),
    quiet: true
});

const { connectDB, disconnectDB } = require("../config/db");
const { User } = require("../models/User");

async function main() {
    const email = String(process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
    const fullName = String(process.env.SUPER_ADMIN_NAME || "TalentIQ Owner").trim();
    const password = String(process.env.SUPER_ADMIN_PASSWORD || "");
    const mongoUri = String(process.env.MONGODB_URI || "").trim();

    if (!mongoUri) {
        throw new Error("MONGODB_URI is required.");
    }
    if (!email || !email.includes("@")) {
        throw new Error("SUPER_ADMIN_EMAIL is required and must be a valid email address.");
    }
    if (password.length < 12) {
        throw new Error("SUPER_ADMIN_PASSWORD must be at least 12 characters long.");
    }

    await connectDB(mongoUri);

    const existing = await User.findOne({ email });
    if (existing) {
        console.log(`Account already exists for ${email} with role "${existing.role}". No changes made.`);
        return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await User.create({
        fullName,
        email,
        passwordHash,
        role: "super_admin",
        organizationId: null,
        status: "active"
    });

    console.log(`Created super_admin account: ${created.email} (id: ${created._id})`);
}

main()
    .catch((err) => {
        console.error("Failed to seed super_admin:", err.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await disconnectDB();
    });
