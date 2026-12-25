const Razorpay = require("razorpay");

let cachedClient = null;
let cachedKeyFingerprint = null;

function getRazorpayCredentials() {
    const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
    const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
    const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
    return { keyId, keySecret, webhookSecret };
}

function isRazorpayConfigured() {
    const { keyId, keySecret } = getRazorpayCredentials();
    return Boolean(keyId && keySecret);
}

function isTestModeConfigured() {
    const { keyId, keySecret } = getRazorpayCredentials();
    return Boolean(keyId.startsWith("rzp_test_") && keySecret);
}

function isWebhookConfigured() {
    const { webhookSecret } = getRazorpayCredentials();
    return Boolean(webhookSecret);
}

function getRazorpayClient() {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
        return null;
    }

    const fingerprint = `${keyId}:${keySecret.length}`;
    if (!cachedClient || cachedKeyFingerprint !== fingerprint) {
        cachedClient = new Razorpay({
            key_id: keyId,
            key_secret: keySecret
        });
        cachedKeyFingerprint = fingerprint;
    }

    return cachedClient;
}

function resetRazorpayClient() {
    cachedClient = null;
    cachedKeyFingerprint = null;
}

module.exports = {
    getRazorpayCredentials,
    isRazorpayConfigured,
    isTestModeConfigured,
    isWebhookConfigured,
    getRazorpayClient,
    resetRazorpayClient
};
