const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const AppError = require("./AppError");

const REFRESH_COOKIE_NAME = "talentiq_rt";
const DEFAULT_ACCESS_TTL = "15m";
const DEFAULT_REFRESH_TTL = "7d";

function getAccessSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET is not configured");
    }
    return secret;
}

function getRefreshSecret() {
    // Prefer dedicated refresh secret; fall back to JWT_SECRET when unset in dev/test
    return process.env.JWT_REFRESH_SECRET || getAccessSecret();
}

function hashToken(rawToken) {
    return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function generateOpaqueToken(bytes = 32) {
    return crypto.randomBytes(bytes).toString("hex");
}

function parseDurationToMs(value, fallbackMs) {
    if (typeof value === "number" && Number.isFinite(value)) return value * 1000;
    const match = String(value || "").trim().match(/^(\d+)([smhd])$/i);
    if (!match) return fallbackMs;

    const amount = Number(match[1]);
    const multipliers = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000
    };
    return amount * multipliers[match[2].toLowerCase()];
}

function signAccessToken(user) {
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || DEFAULT_ACCESS_TTL;
    return jwt.sign(
        {
            sub: String(user._id),
            role: user.role,
            orgId: user.organizationId ? String(user.organizationId) : null,
            tv: user.tokenVersion ?? 0,
            type: "access"
        },
        getAccessSecret(),
        { expiresIn }
    );
}

function signRefreshToken(user, familyId = crypto.randomUUID()) {
    const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || DEFAULT_REFRESH_TTL;
    const token = jwt.sign(
        {
            sub: String(user._id),
            tv: user.tokenVersion ?? 0,
            fid: familyId,
            jti: crypto.randomUUID(),
            type: "refresh"
        },
        getRefreshSecret(),
        { expiresIn }
    );

    const ttlMs = parseDurationToMs(expiresIn, 7 * 24 * 60 * 60 * 1000);
    return {
        token,
        familyId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + ttlMs),
        maxAgeMs: ttlMs
    };
}

function verifyAccessToken(token) {
    const payload = jwt.verify(token, getAccessSecret());
    if (!payload || payload.type !== "access" || !payload.sub) {
        throw AppError.unauthorized("Invalid access token", "INVALID_TOKEN");
    }
    return payload;
}

function verifyRefreshToken(token) {
    const payload = jwt.verify(token, getRefreshSecret());
    if (!payload || payload.type !== "refresh" || !payload.sub || !payload.fid) {
        throw AppError.unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }
    return payload;
}

function resolveCookieSameSite(isProduction) {
    const raw = String(process.env.COOKIE_SAME_SITE || "").trim().toLowerCase();
    if (raw === "strict" || raw === "lax" || raw === "none") {
        return raw;
    }
    return isProduction ? "strict" : "lax";
}

function getRefreshCookieOptions(maxAgeMs) {
    const isProduction = process.env.NODE_ENV === "production";
    const sameSite = resolveCookieSameSite(isProduction);
    // Browsers require Secure=true whenever SameSite=None; always enforce Secure in production.
    const secure = isProduction || sameSite === "none";
    return {
        httpOnly: true,
        secure,
        sameSite,
        path: "/api/v1/auth",
        ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {})
    };
}

function setRefreshCookie(res, token, maxAgeMs) {
    res.cookie(REFRESH_COOKIE_NAME, token, getRefreshCookieOptions(maxAgeMs));
}

function clearRefreshCookie(res) {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
}

module.exports = {
    REFRESH_COOKIE_NAME,
    hashToken,
    generateOpaqueToken,
    parseDurationToMs,
    signAccessToken,
    signRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
    getRefreshCookieOptions,
    setRefreshCookie,
    clearRefreshCookie
};
