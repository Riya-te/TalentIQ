import re
from typing import Dict, List

SKILL_TAXONOMY: Dict[str, List[str]] = {
    "JavaScript": ["javascript", "js", "ecmascript", "es6"],
    "TypeScript": ["typescript", "ts"],
    "Python": ["python", "python3"],
    "Java": ["java", "core java"],
    "C++": ["c++", "cpp"],
    "C#": ["c#", "csharp"],
    "Go": ["golang"],
    "SQL": ["sql", "structured query language"],
    "HTML": ["html", "html5"],
    "CSS": ["css", "css3"],
    "Bash": ["bash", "shell scripting", "bash scripting", "shell"],
    "YAML": ["yaml", "yml"],
    "React": ["react", "reactjs", "react.js"],
    "Next.js": ["next.js", "nextjs"],
    "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
    "Node.js": ["node.js", "nodejs"],
    "Express.js": ["express", "expressjs", "express.js"],
    "FastAPI": ["fastapi", "fast api"],
    "Django": ["django"],
    "Flask": ["flask"],
    "Spring Boot": ["spring boot", "springboot"],
    "REST API": ["rest api", "restful", "rest apis"],
    "GraphQL": ["graphql"],
    "JWT": ["jwt", "json web token"],
    "MongoDB": ["mongodb", "mongo", "mongoose"],
    "PostgreSQL": ["postgresql", "postgres"],
    "MySQL": ["mysql"],
    "Redis": ["redis"],
    "Git": ["git", "github", "gitlab", "bitbucket", "version control"],
    "Docker": ["docker", "dockerfile", "docker compose", "docker-compose", "containers"],
    "Kubernetes": ["kubernetes", "k8s", "helm", "kubectl"],
    "AWS": ["aws", "amazon web services", "aws ec2", "ec2", "aws s3", "s3", "aws lambda", "eks", "ecs"],
    "Azure": ["azure", "microsoft azure", "azure devops"],
    "GCP": ["gcp", "google cloud", "gke"],
    "CI/CD": [
        "ci/cd",
        "cicd",
        "ci / cd",
        "github actions",
        "gitlab ci",
        "continuous integration and continuous delivery",
        "continuous integration and continuous deployment",
        "continuous integration",
        "continuous delivery",
    ],
    "Jenkins": ["jenkins", "jenkinsfile", "jenkins pipeline"],
    "Terraform": ["terraform", "iac", "infrastructure as code", "hcl"],
    "Ansible": ["ansible", "ansible playbook", "configuration management"],
    "Linux": ["linux", "ubuntu", "centos", "debian", "rhel", "unix"],
    "Nginx": ["nginx", "reverse proxy"],
    "Prometheus": ["prometheus", "promql", "alertmanager"],
    "Grafana": ["grafana", "observability"],
    "Jest": ["jest", "supertest"],
    "Pytest": ["pytest"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "scikit-learn": ["scikit-learn", "sklearn"],
    "Machine Learning": ["machine learning", "ml"],
    "NLP": ["nlp", "natural language processing", "tf-idf"],
    "PyTorch": ["pytorch"],
    "TensorFlow": ["tensorflow"],
    "Data Visualization": ["data visualization", "tableau", "power bi", "matplotlib"],
    "Excel": ["excel", "microsoft excel"],
    "Statistics": ["statistics", "probability"],
    "Cybersecurity": ["cybersecurity", "application security", "appsec"],
    "OWASP": ["owasp", "xss", "csrf"],
    "Networking": ["networking", "tcp/ip", "http", "dns", "tls", "vpc", "load balancing"],
    "SIEM": ["siem", "splunk", "wireshark"],
    "System Design": ["system design", "microservices"],
}


def extract_skills(text: str) -> List[str]:
    if not text:
        return []
    found: List[str] = []
    for canonical, aliases in SKILL_TAXONOMY.items():
        for alias in [canonical, *aliases]:
            escaped = re.escape(alias)
            prefix = r"(?<![a-zA-Z0-9_])" if alias[0].isalnum() else ""
            suffix = r"(?![a-zA-Z0-9_+#])" if alias[-1].isalnum() else ""
            if re.search(f"{prefix}{escaped}{suffix}", text, flags=re.IGNORECASE):
                found.append(canonical)
                break
    return found
