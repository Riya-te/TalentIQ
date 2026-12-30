/**
 * Single source of truth for TalentIQ AI Skill Assessment subjects, categories,
 * difficulty levels, grading bands, and default merit-based discount rules.
 *
 * Adding a new subject later only requires appending an entry to SUBJECT_CATALOG.
 */
const crypto = require("crypto");

const ASSESSMENT_CATEGORIES = [
    { key: "cloud_devops", label: "Cloud & DevOps" },
    { key: "programming", label: "Programming" },
    { key: "database", label: "Database" },
    { key: "web_development", label: "Web Development" },
    { key: "cs_fundamentals", label: "Computer Science Fundamentals" }
];

const CATEGORY_KEYS = ASSESSMENT_CATEGORIES.map((c) => c.key);

const SUBJECT_CATALOG = [
    { key: "java", label: "Java", category: "programming" },
    { key: "python", label: "Python", category: "programming" },
    { key: "javascript", label: "JavaScript", category: "programming" },
    { key: "cpp", label: "C++", category: "programming" },
    { key: "sql", label: "SQL", category: "database" },
    { key: "dbms", label: "DBMS", category: "database" },
    { key: "dsa", label: "Data Structures and Algorithms", category: "cs_fundamentals" },
    { key: "operating_systems", label: "Operating Systems", category: "cs_fundamentals" },
    { key: "computer_networks", label: "Computer Networks", category: "cs_fundamentals" },
    { key: "aws", label: "AWS", category: "cloud_devops" },
    { key: "cloud_computing", label: "Cloud Computing", category: "cloud_devops" },
    { key: "linux", label: "Linux", category: "cloud_devops" },
    { key: "devops", label: "DevOps", category: "cloud_devops" },
    { key: "docker", label: "Docker", category: "cloud_devops" },
    { key: "kubernetes", label: "Kubernetes", category: "cloud_devops" },
    { key: "react", label: "React", category: "web_development" },
    { key: "nodejs", label: "Node.js", category: "web_development" }
];

const SUBJECT_KEYS = SUBJECT_CATALOG.map((s) => s.key);
const SUBJECT_MAP = Object.fromEntries(SUBJECT_CATALOG.map((s) => [s.key, s]));

const DIFFICULTY_LEVELS = ["beginner", "intermediate", "advanced"];

const DEFAULT_DISCOUNT_TIERS = [
    { minPercentage: 90, maxPercentage: 100, discountPercentage: 30 },
    { minPercentage: 80, maxPercentage: 89, discountPercentage: 20 },
    { minPercentage: 70, maxPercentage: 79, discountPercentage: 10 }
];

function getCategoryForSubject(subjectKey) {
    const entry = SUBJECT_MAP[String(subjectKey || "").trim().toLowerCase()];
    return entry ? entry.category : null;
}

function getSubjectLabel(subjectKey) {
    const entry = SUBJECT_MAP[String(subjectKey || "").trim().toLowerCase()];
    return entry ? entry.label : String(subjectKey || "");
}

function normalizeQuestionHash(questionText) {
    const normalized = String(questionText || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
    return crypto.createHash("sha256").update(normalized).digest("hex");
}

function computeGrade(percentage) {
    const pct = Number(percentage);
    if (!Number.isFinite(pct)) return "Needs Improvement";
    if (pct >= 90) return "Excellent";
    if (pct >= 80) return "Very Good";
    if (pct >= 70) return "Good";
    return "Needs Improvement";
}

function resolveDiscountPercentage(percentage, tiers = DEFAULT_DISCOUNT_TIERS) {
    const pct = Math.floor(Number(percentage));
    if (!Number.isFinite(pct) || !Array.isArray(tiers)) return 0;

    // Evaluate highest matching threshold first; cap safely at 50%
    const sorted = [...tiers].sort((a, b) => b.minPercentage - a.minPercentage);
    for (const tier of sorted) {
        if (pct >= tier.minPercentage && pct <= tier.maxPercentage) {
            return Math.min(50, Math.max(0, Number(tier.discountPercentage) || 0));
        }
    }
    return 0;
}

function calculateDiscountAmounts(originalAmountPaise, discountPercentage) {
    const orig = Math.max(0, Math.round(Number(originalAmountPaise) || 0));
    const pct = Math.min(50, Math.max(0, Number(discountPercentage) || 0));
    if (orig === 0 || pct === 0) {
        return { originalAmountPaise: orig, discountAmountPaise: 0, discountedAmountPaise: orig };
    }
    const rawDiscount = Math.floor((orig * pct) / 100);
    // Razorpay requires minimum 100 paise (INR 1)
    const discountedAmountPaise = Math.max(100, orig - rawDiscount);
    return {
        originalAmountPaise: orig,
        discountAmountPaise: Math.max(0, orig - discountedAmountPaise),
        discountedAmountPaise
    };
}

module.exports = {
    ASSESSMENT_CATEGORIES,
    CATEGORY_KEYS,
    SUBJECT_CATALOG,
    SUBJECT_KEYS,
    SUBJECT_MAP,
    DIFFICULTY_LEVELS,
    DEFAULT_DISCOUNT_TIERS,
    getCategoryForSubject,
    getSubjectLabel,
    normalizeQuestionHash,
    computeGrade,
    resolveDiscountPercentage,
    calculateDiscountAmounts
};
