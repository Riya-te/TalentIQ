const fs = require("fs");
const path = require("path");

/**
 * Single source of truth for canonical skills and aliases shared with the
 * Python FastAPI ML service (`shared/skill_taxonomy.json`).
 */
function loadSharedTaxonomy() {
    const candidates = [
        process.env.SKILL_TAXONOMY_PATH,
        path.resolve(__dirname, "../../../shared/skill_taxonomy.json"),
        path.resolve(process.cwd(), "../shared/skill_taxonomy.json"),
        path.resolve(process.cwd(), "shared/skill_taxonomy.json")
    ].filter(Boolean);

    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
            if (Array.isArray(parsed.skills) && parsed.skills.length > 0) {
                return parsed.skills;
            }
        }
    }

    throw new Error("Unable to locate shared/skill_taxonomy.json");
}

const SKILL_TAXONOMY = loadSharedTaxonomy();

const ALIAS_TO_CANONICAL = new Map();
for (const entry of SKILL_TAXONOMY) {
    ALIAS_TO_CANONICAL.set(entry.canonical.toLowerCase(), entry.canonical);
    for (const alias of entry.aliases) {
        ALIAS_TO_CANONICAL.set(alias.toLowerCase(), entry.canonical);
    }
}

const TARGET_ROLES = [
    {
        key: "fullstack-developer",
        title: "Full-Stack Developer",
        category: "Software Engineering",
        description: "End-to-end web application development across modern React frontends, Node.js APIs, and databases.",
        requiredSkills: ["JavaScript", "React", "Node.js", "Express.js", "REST API", "MongoDB", "SQL", "Git"],
        preferredSkills: ["TypeScript", "Docker", "Jest", "Tailwind CSS", "CI/CD", "AWS"]
    },
    {
        key: "backend-engineer-node",
        title: "Backend Engineer (Node.js)",
        category: "Software Engineering",
        description: "Scalable REST APIs, database modeling, authentication, security hardening, and testing.",
        requiredSkills: ["JavaScript", "Node.js", "Express.js", "REST API", "MongoDB", "PostgreSQL", "JWT", "Git"],
        preferredSkills: ["TypeScript", "Docker", "Redis", "Jest", "System Design", "CI/CD", "RBAC"]
    },
    {
        key: "frontend-engineer-react",
        title: "Frontend Engineer (React)",
        category: "Software Engineering",
        description: "Accessible, responsive user interfaces with React, state management, and modern CSS tooling.",
        requiredSkills: ["JavaScript", "HTML", "CSS", "React", "Responsive Design", "REST API", "Git"],
        preferredSkills: ["TypeScript", "Tailwind CSS", "Next.js", "Accessibility", "Cypress", "Vite"]
    },
    {
        key: "data-analyst",
        title: "Data Analyst",
        category: "Data & Analytics",
        description: "Turning structured datasets into actionable insights through SQL, Python, statistics, and dashboards.",
        requiredSkills: ["SQL", "Python", "Excel", "Pandas", "Data Visualization", "Statistics"],
        preferredSkills: ["NumPy", "PostgreSQL", "Git", "Machine Learning"]
    },
    {
        key: "ml-ai-engineer",
        title: "ML / AI Engineer",
        category: "Data & AI",
        description: "Building, evaluating, and serving NLP and machine learning pipelines via FastAPI and Docker.",
        requiredSkills: ["Python", "Machine Learning", "scikit-learn", "Pandas", "NumPy", "SQL", "Git"],
        preferredSkills: ["NLP", "FastAPI", "Docker", "PyTorch", "TensorFlow", "AWS"]
    },
    {
        key: "devops-engineer",
        title: "DevOps Engineer",
        category: "Cloud & Infrastructures",
        description: "Automating builds, deployments, containers, cloud infrastructure, and production observability.",
        requiredSkills: ["Linux", "Git", "Docker", "CI/CD", "AWS", "Bash", "Networking"],
        preferredSkills: ["Jenkins", "Kubernetes", "Terraform", "Ansible", "Prometheus", "Grafana", "Nginx", "Python"]
    },
    {
        key: "java-backend-developer",
        title: "Java Backend Developer",
        category: "Software Engineering",
        description: "Enterprise backend microservices with Java, Spring Boot, relational databases, and automated tests.",
        requiredSkills: ["Java", "Spring Boot", "REST API", "SQL", "PostgreSQL", "Git", "Unit Testing"],
        preferredSkills: ["Docker", "Kubernetes", "Redis", "System Design", "CI/CD", "AWS"]
    },
    {
        key: "cybersecurity-analyst",
        title: "Cybersecurity Analyst",
        category: "Security",
        description: "Securing web applications, APIs, cloud workloads, and monitoring network anomalies.",
        requiredSkills: ["Cybersecurity", "Networking", "Linux", "OWASP", "SIEM"],
        preferredSkills: ["Python", "Bash", "AWS", "Docker", "JWT", "OAuth"]
    }
];

function canonicalizeSkill(rawSkill) {
    const trimmed = String(rawSkill || "").trim();
    if (!trimmed) return "";
    const mapped = ALIAS_TO_CANONICAL.get(trimmed.toLowerCase());
    return mapped || trimmed;
}

function getTargetRoleByKey(key) {
    if (!key) return null;
    return TARGET_ROLES.find((role) => role.key === String(key).trim().toLowerCase()) || null;
}

module.exports = {
    SKILL_TAXONOMY,
    ALIAS_TO_CANONICAL,
    TARGET_ROLES,
    canonicalizeSkill,
    getTargetRoleByKey
};
