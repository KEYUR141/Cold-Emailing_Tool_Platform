import io
import re
from pypdf import PdfReader

KNOWN_SKILLS = [
    "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI",
    "Django", "Flask", "PostgreSQL", "MongoDB", "Redis", "Docker", "Kubernetes",
    "AWS", "GCP", "Go", "Rust", "Java", "C++", "SQL", "GraphQL", "Tailwind CSS",
    "PyTorch", "TensorFlow", "LLMs", "RAG", "LangChain", "OpenAI", "Hugging Face",
    "Vector Databases", "AI Agents", "Prompt Engineering", "NLP", "Computer Vision",
    "Distributed Systems", "System Design", "APIs", "MCP", "Git", "Linux",
    "React Native", "Flutter", "ClickHouse", "OpenTelemetry", "Product Design",
]

KNOWN_INTERESTS = [
    "AI Agents", "Consumer AI", "DevTools", "FinTech", "SaaS", "Open Source",
    "EdTech", "CareerTech", "Hiring", "Quick Commerce", "DeepTech", "Voice AI",
    "Payments", "Distributed Systems", "Developer Experience", "Product Craft",
    "Startups", "Growth", "B2B SaaS", "Workflow Automation",
]

KNOWN_CITIES = [
    "Bengaluru", "Bangalore", "Mumbai", "Delhi", "Delhi NCR", "Gurgaon", "Gurugram",
    "Noida", "Pune", "Hyderabad", "Chennai", "Nagpur", "Ahmedabad", "Kolkata", "Remote",
]

KNOWN_COMPANIES = [
    "Google", "Microsoft", "Amazon", "Meta", "Flipkart", "Razorpay", "Zerodha",
    "Swiggy", "Zomato", "CRED", "Postman", "BrowserStack", "Hasura", "TCS",
    "Infosys", "Wipro", "Accenture", "Deloitte", "Goldman Sachs", "JPMorgan",
    "Morgan Stanley", "Uber", "Atlassian", "Adobe", "Salesforce", "Rubrik",
    "ClearTax", "Unacademy", "Meesho", "PhonePe", "Paytm", "Ola",
]

COLLEGE_PATTERN = re.compile(
    r"\b((?:IIT|NIT|IIIT|BITS|IIM)\s+[A-Za-z]+|"
    r"[A-Z][A-Za-z.&'\s]{2,45}(?:University|Institute of Technology|College of Engineering|School of Technology))\b"
)


def extract_text_from_pdf(file_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    chunks: list[str] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if text.strip():
            chunks.append(text.strip())
    return "\n".join(chunks)


def _match_terms(text: str, candidates: list[str]) -> list[str]:
    lower_text = text.lower()
    found: list[str] = []
    for term in candidates:
        pattern = r"(?<![a-z0-9])" + re.escape(term.lower()) + r"(?![a-z0-9])"
        if re.search(pattern, lower_text):
            if term == "Bangalore":
                if "Bengaluru" not in found:
                    found.append("Bengaluru")
            elif term in ("Gurgaon", "Gurugram", "Noida", "Delhi"):
                if "Delhi NCR" not in found:
                    found.append("Delhi NCR")
            elif term not in found:
                found.append(term)
    return found


def parse_resume_facts(raw_text: str) -> dict:
    clean_text = re.sub(r"\s+", " ", raw_text).strip()

    # Education extraction
    colleges: list[str] = []
    for match in COLLEGE_PATTERN.findall(raw_text):
        cleaned = re.sub(r"\s+", " ", match).strip(" ,.-|")
        if 3 <= len(cleaned) <= 65 and cleaned not in colleges:
            colleges.append(cleaned)
        if len(colleges) >= 3:
            break

    skills = _match_terms(raw_text, KNOWN_SKILLS)
    interests = _match_terms(raw_text, KNOWN_INTERESTS)
    companies = _match_terms(raw_text, KNOWN_COMPANIES)
    cities = _match_terms(raw_text, KNOWN_CITIES)

    # Infer interests from skills if few explicit domain keywords appeared
    if not interests:
        if any(s in skills for s in ("LLMs", "RAG", "AI Agents", "PyTorch", "NLP")):
            interests.extend(["AI Agents", "Consumer AI"])
        if any(s in skills for s in ("React", "TypeScript", "FastAPI", "PostgreSQL")):
            interests.extend(["DevTools", "SaaS"])

    target_roles = ["Full-Stack Engineer Intern", "AI Engineer Intern"]
    if any(s in skills for s in ("PyTorch", "LLMs", "RAG", "NLP")):
        target_roles = ["AI / Full-Stack Intern", "Founding Engineer Intern"]

    school_short = colleges[0] if colleges else None
    hometown = cities[0] if cities else None

    bio_parts = []
    if school_short:
        bio_parts.append(f"Builder from {school_short}")
    if skills[:5]:
        bio_parts.append(f"working with {', '.join(skills[:5])}")
    if interests[:3]:
        bio_parts.append(f"excited about {', '.join(interests[:3])}")
    short_bio = " ".join(bio_parts).strip()
    if not short_bio:
        short_bio = clean_text[:240]

    return {
        "school_short_name": school_short,
        "hometown": hometown,
        "short_bio": short_bio,
        "education": colleges,
        "past_companies": companies[:6],
        "skills": skills[:15],
        "interests": list(dict.fromkeys(interests))[:8],
        "target_roles": target_roles,
        "preferred_cities": cities[:4] or ["Bengaluru", "Remote"],
        "preferred_stages": ["Pre-Seed", "Seed", "Series A"],
    }
