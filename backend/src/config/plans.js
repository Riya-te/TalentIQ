/**
 * Single backend source of truth for TalentIQ candidate subscription plans.
 * Frontend pricing displays are populated from this catalog; payment amounts
 * are always calculated on the server in INR paise (1 INR = 100 paise).
 *
 * Employment applications and fair consideration remain completely FREE.
 */

const PLANS = {
    free: {
        id: "free",
        name: "Free",
        priceInr: 0,
        amountPaise: 0,
        currency: "INR",
        durationDays: null,
        billingLabel: "Free forever",
        isPurchasable: false,
        features: [
            "Basic resume analysis",
            "Job applications (always free)",
            "Application tracking & notifications",
            "Basic candidate dashboard"
        ]
    },
    premium_monthly: {
        id: "premium_monthly",
        name: "Premium",
        priceInr: 199,
        amountPaise: 19900,
        currency: "INR",
        durationDays: 30,
        billingLabel: "₹199 / month (one-time test payment)",
        isPurchasable: true,
        features: [
            "Advanced resume analysis",
            "Detailed skill-gap analysis",
            "Personalized learning roadmaps",
            "AI interview preparation",
            "Advanced career insights"
        ]
    }
};

const PURCHASABLE_PLAN_IDS = Object.values(PLANS)
    .filter((plan) => plan.isPurchasable)
    .map((plan) => plan.id);

function getPlanById(planId) {
    if (!planId) return null;
    return PLANS[String(planId).trim().toLowerCase()] || null;
}

function listPublicPlans() {
    return Object.values(PLANS).map((plan) => ({ ...plan }));
}

module.exports = {
    PLANS,
    PURCHASABLE_PLAN_IDS,
    getPlanById,
    listPublicPlans
};
