/**
 * Curated target role definitions and canonical skill taxonomy.
 * Used for deterministic skill extraction and role-based skill-gap comparisons.
 */

const SKILL_TAXONOMY = [
    // Languages
    { canonical: "JavaScript", aliases: ["javascript", "js", "ecmascript", "es6", "es6+"] },
    { canonical: "TypeScript", aliases: ["typescript", "ts"] },
    { canonical: "Python", aliases: ["python", "python3", "py"] },
    { canonical: "Java", aliases: ["java", "core java", "java 17", "java 11"] },
    { canonical: "C++", aliases: ["c++", "cpp"] },
    { canonical: "C#", aliases: ["c#", "csharp", "c sharp"] },
    { canonical: "C", aliases: ["c language"] },
    { canonical: "Go", aliases: ["golang", "go lang"] },
    { canonical: "Rust", aliases: ["rust", "rustlang"] },
    { canonical: "SQL", aliases: ["sql", "structured query language"] },
    { canonical: "HTML", aliases: ["html", "html5"] },
    { canonical: "CSS", aliases: ["css", "css3"] },
    { canonical: "Bash", aliases: ["bash", "shell scripting", "shell script", "bash scripting", "shell"] },
    { canonical: "YAML", aliases: ["yaml", "yml"] },
    { canonical: "PHP", aliases: ["php"] },

    // Frontend
    { canonical: "React", aliases: ["react", "reactjs", "react.js", "react 19", "react 18"] },
    { canonical: "Next.js", aliases: ["next.js", "nextjs", "next js"] },
    { canonical: "Vue.js", aliases: ["vue", "vuejs", "vue.js"] },
    { canonical: "Angular", aliases: ["angular", "angularjs"] },
    { canonical: "Tailwind CSS", aliases: ["tailwind", "tailwindcss", "tailwind css"] },
    { canonical: "Redux", aliases: ["redux", "redux toolkit", "rtk"] },
    { canonical: "Vite", aliases: ["vite", "vitejs"] },
    { canonical: "Responsive Design", aliases: ["responsive design", "mobile first", "media queries"] },
    { canonical: "Accessibility", aliases: ["accessibility", "a11y", "wcag", "aria"] },

    // Backend & APIs
    { canonical: "Node.js", aliases: ["node.js", "nodejs", "node js"] },
    { canonical: "Express.js", aliases: ["express", "expressjs", "express.js"] },
    { canonical: "FastAPI", aliases: ["fastapi", "fast api"] },
    { canonical: "Django", aliases: ["django"] },
    { canonical: "Flask", aliases: ["flask"] },
    { canonical: "Spring Boot", aliases: ["spring boot", "springboot", "spring framework"] },
    { canonical: ".NET", aliases: [".net", "dotnet", "asp.net", "asp.net core"] },
    { canonical: "REST API", aliases: ["rest", "rest api", "restful", "restful api", "rest apis"] },
    { canonical: "GraphQL", aliases: ["graphql", "graph ql", "apollo"] },
    { canonical: "WebSockets", aliases: ["websocket", "websockets", "socket.io"] },
    { canonical: "JWT", aliases: ["jwt", "json web token", "json web tokens"] },
    { canonical: "OAuth", aliases: ["oauth", "oauth2", "oauth 2.0", "openid connect"] },
    { canonical: "RBAC", aliases: ["rbac", "role-based access control", "role based access control"] },

    // Databases & Caching
    { canonical: "MongoDB", aliases: ["mongodb", "mongo", "mongoose", "mongodb atlas"] },
    { canonical: "PostgreSQL", aliases: ["postgresql", "postgres", "psql"] },
    { canonical: "MySQL", aliases: ["mysql"] },
    { canonical: "Redis", aliases: ["redis"] },
    { canonical: "Firebase", aliases: ["firebase", "firestore"] },
    { canonical: "Elasticsearch", aliases: ["elasticsearch", "elastic search"] },

    // Cloud, DevOps & Infrastructure
    { canonical: "Git", aliases: ["git", "github", "gitlab", "bitbucket", "version control"] },
    { canonical: "Docker", aliases: ["docker", "dockerfile", "docker compose", "docker-compose", "containers", "containerization"] },
    { canonical: "Kubernetes", aliases: ["kubernetes", "k8s", "helm", "kubectl"] },
    { canonical: "AWS", aliases: ["aws", "amazon web services", "aws ec2", "ec2", "aws s3", "s3", "aws lambda", "lambda", "aws iam", "aws vpc", "aws eks", "aws ecs", "cloudformation"] },
    { canonical: "Azure", aliases: ["azure", "microsoft azure", "azure devops"] },
    { canonical: "GCP", aliases: ["gcp", "google cloud", "google cloud platform", "gke"] },
    { canonical: "CI/CD", aliases: ["ci/cd", "cicd", "ci / cd", "github actions", "gitlab ci", "continuous integration and continuous delivery", "continuous integration and continuous deployment", "continuous integration", "continuous delivery", "continuous deployment"] },
    { canonical: "Jenkins", aliases: ["jenkins", "jenkinsfile", "jenkins pipeline"] },
    { canonical: "Terraform", aliases: ["terraform", "iac", "infrastructure as code", "hcl"] },
    { canonical: "Ansible", aliases: ["ansible", "ansible playbook", "ansible playbooks", "configuration management"] },
    { canonical: "Linux", aliases: ["linux", "ubuntu", "centos", "debian", "rhel", "unix", "linux administration"] },
    { canonical: "Nginx", aliases: ["nginx", "reverse proxy"] },
    { canonical: "Prometheus", aliases: ["prometheus", "promql", "alertmanager"] },
    { canonical: "Grafana", aliases: ["grafana", "observability", "monitoring dashboards"] },

    // Testing & Quality
    { canonical: "Jest", aliases: ["jest", "supertest"] },
    { canonical: "Pytest", aliases: ["pytest"] },
    { canonical: "Unit Testing", aliases: ["unit testing", "unit tests", "integration testing", "automated testing"] },
    { canonical: "Cypress", aliases: ["cypress", "playwright", "e2e testing"] },
    { canonical: "Postman", aliases: ["postman", "swagger", "openapi"] },

    // Data, Analytics & ML
    { canonical: "Pandas", aliases: ["pandas"] },
    { canonical: "NumPy", aliases: ["numpy"] },
    { canonical: "scikit-learn", aliases: ["scikit-learn", "sklearn", "scikit learn"] },
    { canonical: "Machine Learning", aliases: ["machine learning", "ml", "supervised learning", "unsupervised learning"] },
    { canonical: "NLP", aliases: ["nlp", "natural language processing", "tf-idf", "tfidf"] },
    { canonical: "PyTorch", aliases: ["pytorch"] },
    { canonical: "TensorFlow", aliases: ["tensorflow", "keras"] },
    { canonical: "Data Visualization", aliases: ["data visualization", "matplotlib", "seaborn", "tableau", "power bi", "powerbi"] },
    { canonical: "Excel", aliases: ["excel", "microsoft excel", "spreadsheets"] },
    { canonical: "Statistics", aliases: ["statistics", "probability", "a/b testing", "hypothesis testing"] },

    // Security & Architecture
    { canonical: "Cybersecurity", aliases: ["cybersecurity", "application security", "appsec", "infosec"] },
    { canonical: "OWASP", aliases: ["owasp", "owasp top 10", "xss", "csrf", "sql injection"] },
    { canonical: "Networking", aliases: ["networking", "tcp/ip", "http", "https", "dns", "tls", "ssl", "vpc", "load balancing"] },
    { canonical: "SIEM", aliases: ["siem", "splunk", "wireshark", "nmap"] },
    { canonical: "System Design", aliases: ["system design", "microservices", "distributed systems", "scalability"] },
    { canonical: "Data Structures", aliases: ["data structures", "algorithms", "dsa", "problem solving"] }
];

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
        category: "Cloud & Infrastructure",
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
