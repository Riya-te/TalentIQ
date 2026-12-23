const { getUserSubscription } = require("../services/payment.service");
const AppError = require("../utils/AppError");

/**
 * Reusable backend subscription access guard.
 * Reads verified MongoDB Payment records (never trusts client flags) and reverts
 * expired Premium subscriptions to FREE automatically.
 */
async function attachSubscription(req, _res, next) {
    if (!req.user?._id) {
        return next(AppError.unauthorized("Authentication required", "UNAUTHORIZED"));
    }
    req.subscription = await getUserSubscription(req.user._id);
    return next();
}

async function requirePremium(req, _res, next) {
    if (!req.user?._id) {
        return next(AppError.unauthorized("Authentication required", "UNAUTHORIZED"));
    }
    const subscription = await getUserSubscription(req.user._id);
    req.subscription = subscription;

    if (!subscription.isPremium) {
        return next(
            AppError.forbidden(
                "An active TalentIQ Premium subscription is required to access this feature.",
                "PREMIUM_REQUIRED"
            )
        );
    }

    return next();
}

module.exports = {
    attachSubscription,
    requirePremium
};
