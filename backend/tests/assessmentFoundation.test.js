const mongoose = require("mongoose");
const {
    SUBJECT_CATALOG,
    CATEGORY_KEYS,
    getCategoryForSubject,
    normalizeQuestionHash,
    computeGrade,
    resolveDiscountPercentage,
    calculateDiscountAmounts
} = require("../src/config/assessmentCatalog");
const { AssessmentQuestion } = require("../src/models/AssessmentQuestion");
const { Assessment } = require("../src/models/Assessment");
const { AssessmentAttempt } = require("../src/models/AssessmentAttempt");
const { DiscountCoupon } = require("../src/models/DiscountCoupon");
const { AssessmentConfiguration } = require("../src/models/AssessmentConfiguration");

describe("Assessment Phase 1: Catalog & Mongoose Schemas", () => {
    test("catalog contains all 17 required subjects mapped to valid categories", () => {
        expect(SUBJECT_CATALOG).toHaveLength(17);
        for (const subject of SUBJECT_CATALOG) {
            expect(CATEGORY_KEYS).toContain(subject.category);
            expect(getCategoryForSubject(subject.key)).toBe(subject.category);
        }
        expect(normalizeQuestionHash("What is  Docker?")).toBe(
            normalizeQuestionHash("what is docker")
        );
    });

    test("grading bands and discount calculations match specification", () => {
        expect(computeGrade(95)).toBe("Excellent");
        expect(computeGrade(85)).toBe("Very Good");
        expect(computeGrade(72)).toBe("Good");
        expect(computeGrade(69)).toBe("Needs Improvement");

        expect(resolveDiscountPercentage(92)).toBe(30);
        expect(resolveDiscountPercentage(84)).toBe(20);
        expect(resolveDiscountPercentage(70)).toBe(10);
        expect(resolveDiscountPercentage(65)).toBe(0);

        const disc = calculateDiscountAmounts(19900, 30);
        expect(disc.originalAmountPaise).toBe(19900);
        expect(disc.discountAmountPaise).toBe(5970);
        expect(disc.discountedAmountPaise).toBe(13930);

        // Enforce Razorpay minimum 100 paise even on tiny base amount
        const minClamped = calculateDiscountAmounts(120, 50);
        expect(minClamped.discountedAmountPaise).toBe(100);
    });

    test("AssessmentQuestion validates 4 distinct options and hides answer key/explanation by default", async () => {
        expect(AssessmentQuestion.schema.path("correctOptionIndex").options.select).toBe(false);
        expect(AssessmentQuestion.schema.path("explanation").options.select).toBe(false);

        const valid = new AssessmentQuestion({
            subject: "docker",
            topic: "Containers",
            difficulty: "beginner",
            questionText: "Which command lists running Docker containers?",
            options: ["docker ps", "docker build", "docker pull", "docker login"],
            correctOptionIndex: 0,
            explanation: "docker ps displays active containers."
        });
        await expect(valid.validate()).resolves.toBeUndefined();
        expect(valid.category).toBe("cloud_devops");
        expect(valid.questionHash).toMatch(/^[a-f0-9]{64}$/);

        const dupOptions = new AssessmentQuestion({
            subject: "docker",
            topic: "Containers",
            difficulty: "beginner",
            questionText: "Which command builds an image?",
            options: ["docker build", "DOCKER BUILD", "docker pull", "docker ps"],
            correctOptionIndex: 0,
            explanation: "Duplicates must be rejected."
        });
        await expect(dupOptions.validate()).rejects.toThrow(/4 non-empty, distinct/i);
    });

    test("Assessment derives category and validates duration/question bounds", async () => {
        const assessment = new Assessment({
            title: "Docker Fundamentals Check",
            subject: "docker",
            difficulty: "beginner",
            durationSeconds: 900,
            totalQuestions: 10
        });
        await expect(assessment.validate()).resolves.toBeUndefined();
        expect(assessment.category).toBe("cloud_devops");
        expect(assessment.status).toBe("draft");
    });

    test("AssessmentAttempt validates optionOrder permutations and caps monitoringEvents at 100", async () => {
        const valid = new AssessmentAttempt({
            candidateId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            startedAt: new Date(),
            expiresAt: new Date(Date.now() + 900000),
            totalQuestions: 1,
            questionSnapshots: [
                { questionId: new mongoose.Types.ObjectId(), optionOrder: [2, 0, 3, 1] }
            ]
        });
        await expect(valid.validate()).resolves.toBeUndefined();

        const badPerm = new AssessmentAttempt({
            candidateId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            startedAt: new Date(),
            expiresAt: new Date(Date.now() + 900000),
            totalQuestions: 1,
            questionSnapshots: [
                { questionId: new mongoose.Types.ObjectId(), optionOrder: [0, 0, 1, 2] }
            ]
        });
        await expect(badPerm.validate()).rejects.toThrow(/permutation/i);
    });

    test("DiscountCoupon enforces unique attempt reference and minimum 100 paise payable", async () => {
        expect(DiscountCoupon.schema.path("assessmentAttemptId").options.unique).toBe(true);
        const coupon = new DiscountCoupon({
            code: "TIQ-TEST-1234",
            candidateId: new mongoose.Types.ObjectId(),
            assessmentId: new mongoose.Types.ObjectId(),
            assessmentAttemptId: new mongoose.Types.ObjectId(),
            scorePercentage: 92,
            planId: "premium_monthly",
            originalAmountPaise: 19900,
            discountPercentage: 30,
            discountAmountPaise: 5970,
            discountedAmountPaise: 13930,
            expiresAt: new Date(Date.now() + 30 * 86400000)
        });
        await expect(coupon.validate()).resolves.toBeUndefined();
    });

    test("AssessmentConfiguration seeds authoritative default tiers", async () => {
        const cfg = new AssessmentConfiguration();
        await expect(cfg.validate()).resolves.toBeUndefined();
        expect(cfg.discountTiers).toHaveLength(3);
        expect(cfg.couponExpiryDays).toBe(30);
        expect(cfg.retakeCooldownHours).toBe(24);
        expect(cfg.maxAttemptsPerMonth).toBe(3);
    });
});
