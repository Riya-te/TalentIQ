const { canonicalizeSkill } = require("../src/data/targetRoles");
const mlClient = require("../src/services/mlClient.service");
const { parseResumeBuffer } = require("../src/services/resumeParser.service");

describe("Phase A: Shared Taxonomy & Express-to-FastAPI ML Client", () => {
    const originalFetch = global.fetch;
    const originalUrl = process.env.ML_SERVICE_URL;
    const originalKey = process.env.ML_SERVICE_API_KEY;
    const originalTimeout = process.env.ML_SERVICE_TIMEOUT_MS;

    beforeEach(() => {
        process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
        process.env.ML_SERVICE_API_KEY = "internal-test-secret-key";
        process.env.ML_SERVICE_TIMEOUT_MS = "2000";
        mlClient.resetCircuitBreaker();
    });

    afterEach(() => {
        global.fetch = originalFetch;
        if (originalUrl === undefined) delete process.env.ML_SERVICE_URL;
        else process.env.ML_SERVICE_URL = originalUrl;
        if (originalKey === undefined) delete process.env.ML_SERVICE_API_KEY;
        else process.env.ML_SERVICE_API_KEY = originalKey;
        if (originalTimeout === undefined) delete process.env.ML_SERVICE_TIMEOUT_MS;
        else process.env.ML_SERVICE_TIMEOUT_MS = originalTimeout;
        mlClient.resetCircuitBreaker();
    });

    test("shared taxonomy resolves required aliases accurately", () => {
        expect(canonicalizeSkill("K8s")).toBe("Kubernetes");
        expect(canonicalizeSkill("AWS EC2")).toBe("AWS");
        expect(canonicalizeSkill("NodeJS")).toBe("Node.js");
        expect(canonicalizeSkill("Continuous Integration and Continuous Delivery")).toBe("CI/CD");
    });

    test("FastAPI parse success sends X-Internal-API-Key and respects enable_ocr flag", async () => {
        const fetchMock = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                parser_source: "ml_service",
                ocr_attempted: false,
                ocr_available: null,
                warnings: [],
                extracted_data: {
                    word_count: 25,
                    character_count: 160,
                    skills: ["k8s", "AWS EC2", "NodeJS"],
                    experience: [],
                    projects: [],
                    education: [],
                    certifications: [],
                    achievements: []
                }
            })
        });
        global.fetch = fetchMock;

        const pdf = Buffer.from("%PDF-1.4\nBT (Docker Kubernetes) Tj ET\n%%EOF", "latin1");
        const parsed = await parseResumeBuffer(pdf, {
            mimeType: "application/pdf",
            originalFilename: "resume.pdf",
            forceOcr: false
        });

        expect(parsed.parserSource).toBe("ml_service");
        expect(parsed.processingStatus).toBe("completed");
        expect(parsed.extractedData.skills).toEqual(["Kubernetes", "AWS", "Node.js"]);

        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe("http://127.0.0.1:8000/internal/v1/resumes/parse");
        expect(options.headers["X-Internal-API-Key"]).toBe("internal-test-secret-key");
        const sentBody = JSON.parse(options.body);
        expect(sentBody.enable_ocr).toBe(false);
    });

    test("FastAPI match success returns uncalibrated lexical similarity and separate coverage", async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                lexical_similarity: 0.3412,
                tfidf_cosine_similarity: 0.3412,
                is_calibrated_percentage: false,
                required_skill_coverage: { matched: 2, total: 3, percentage: 67 },
                preferred_skill_coverage: { matched: 1, total: 1, percentage: 100 },
                top_overlapping_terms: ["docker", "kubernetes"],
                explanation: "Uncalibrated lexical overlap"
            })
        });

        const res = await mlClient.matchResumeToJob({
            resumeText: "Docker Kubernetes AWS",
            jobText: "Docker Kubernetes Terraform",
            requiredSkills: ["Docker", "Kubernetes", "Terraform"],
            preferredSkills: ["AWS"]
        });

        expect(res.ok).toBe(true);
        expect(res.data.lexical_similarity).toBe(0.3412);
        expect(res.data.is_calibrated_percentage).toBe(false);
        expect(res.data.top_overlapping_terms).toEqual(["docker", "kubernetes"]);
    });

    test("FastAPI timeout returns safe failure without retry and falls back to Node parser", async () => {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        const fetchMock = jest.fn().mockRejectedValue(abortErr);
        global.fetch = fetchMock;

        const pdf = Buffer.from(
            "%PDF-1.4\nstream\nBT (Skills Docker Kubernetes Linux Git AWS Bash Networking Jenkins Terraform Ansible Prometheus Grafana Node.js React) Tj ET\nendstream\n%%EOF",
            "latin1"
        );
        const parsed = await parseResumeBuffer(pdf, {
            mimeType: "application/pdf",
            originalFilename: "resume.pdf"
        });

        // No automatic retry on expensive ML request
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(parsed.parserSource).toBe("node_parser");
        expect(parsed.extractedData.skills).toEqual(
            expect.arrayContaining(["Docker", "Kubernetes", "Linux", "Terraform", "Ansible"])
        );
    });

    test("FastAPI unavailable opens circuit breaker after 3 failures and short-circuits further calls", async () => {
        const fetchMock = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"));
        global.fetch = fetchMock;

        for (let i = 0; i < 3; i++) {
            const res = await mlClient.matchResumeToJob({
                resumeText: "Python",
                jobText: "Python"
            });
            expect(res.ok).toBe(false);
            expect(res.reason).toBe("unreachable");
        }

        expect(mlClient.getCircuitState().state).toBe("open");
        expect(fetchMock).toHaveBeenCalledTimes(3);

        // 4th call must short-circuit without calling fetch
        const blocked = await mlClient.matchResumeToJob({
            resumeText: "Python",
            jobText: "Python"
        });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toBe("circuit_open");
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    test("handles missing ML_SERVICE_URL cleanly without calling fetch", async () => {
        delete process.env.ML_SERVICE_URL;
        const fetchMock = jest.fn();
        global.fetch = fetchMock;

        expect(mlClient.isConfigured()).toBe(false);
        const res = await mlClient.matchResumeToJob({ resumeText: "JS", jobText: "JS" });
        expect(res.ok).toBe(false);
        expect(res.reason).toBe("not_configured");
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
