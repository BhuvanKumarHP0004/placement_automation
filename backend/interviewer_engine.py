"""
Interviewer Engine:
Handles Node 1 (Prepare Question Plan) and Node 2 (Voice Interview logic & vague-answer detection).
Supports Google Gemini via google-genai SDK with an intelligent offline fallback engine.
"""

import os
import re
import json
import logging
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field

logger = logging.getLogger("interviewer_engine")
logging.basicConfig(level=logging.INFO)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


class QuestionItem(BaseModel):
    id: int
    area: str  # "Projects", "Technical knowledge", "Role requirements", "Behavioral skills"
    question: str
    target_topic: str
    context_note: str
    probe_hints: List[str] = Field(default_factory=list)


class InterviewPlan(BaseModel):
    candidate_name: str
    target_role: str
    summary: str
    projects: List[Dict[str, Any]]
    skills: List[str]
    role_requirements: List[str]
    questions: List[QuestionItem]


# -------------------------------------------------------------
# LLM Client initialization
# -------------------------------------------------------------
def get_gemini_client():
    if not GEMINI_API_KEY or GEMINI_API_KEY.lower().startswith("your_"):
        return None
    try:
        from google import genai
        return genai.Client(api_key=GEMINI_API_KEY)
    except Exception as exc:
        logger.warning(f"Could not initialize Google GenAI client: {exc}")
        return None


# -------------------------------------------------------------
# Heuristic Resume Parsing Helper (for resilient offline fallback)
# -------------------------------------------------------------
def extract_candidate_entities_heuristically(resume_text: str, candidate_name: str, target_role: str) -> Dict[str, Any]:
    lines = [l.strip() for l in resume_text.splitlines() if l.strip()]

    # Extract skills
    skill_keywords = [
        "Python", "PyTorch", "TensorFlow", "FastAPI", "Docker", "FAISS", "LangChain",
        "Hugging Face", "SQL", "PostgreSQL", "MongoDB", "Redis", "Git", "REST APIs",
        "C++", "Java", "JavaScript", "TypeScript", "React", "Node.js", "Linux",
        "Kubernetes", "AWS", "GCP", "Scikit-Learn", "Pandas", "NumPy", "NLP", "LLM"
    ]
    found_skills = []
    text_lower = resume_text.lower()
    for sk in skill_keywords:
        pattern = r"\b" + re.escape(sk.lower()) + r"\b"
        if re.search(pattern, text_lower):
            found_skills.append(sk)
    if not found_skills:
        found_skills = ["Python", "FastAPI", "Data Structures", "System Design", "Git"]

    # Extract projects
    projects = []
    project_headers = ["project", "projects", "academic projects", "technical projects"]
    in_project_section = False
    current_proj = None

    for line in lines:
        lower_line = line.lower()
        if any(h in lower_line for h in project_headers) and len(line) < 35:
            in_project_section = True
            continue
        if in_project_section and any(h in lower_line for h in ["experience", "education", "skills", "certifications", "leadership"]):
            break
        if in_project_section:
            # Check for project title indicator (numbering or bullet)
            if re.match(r"^(\d+[\.\)]|[-*•])\s+[A-Za-z]", line) or (len(line) < 60 and not line.endswith(".")):
                clean_title = re.sub(r"^(\d+[\.\)]|[-*•])\s*", "", line).strip()
                if clean_title and len(clean_title) > 4:
                    if current_proj:
                        projects.append(current_proj)
                    current_proj = {"name": clean_title, "description": "", "technologies": []}
            elif current_proj:
                current_proj["description"] += " " + line.strip()

    if current_proj:
        projects.append(current_proj)

    # Fallback default project if none matched
    if not projects:
        # Check if chatbot is mentioned in resume
        if "chatbot" in text_lower or "helpdesk" in text_lower:
            projects.append({
                "name": "Python-based College Helpdesk Chatbot",
                "description": "Conversational retrieval agent for university FAQ queries using sentence embeddings and FAISS vector search.",
                "technologies": ["Python", "FAISS", "FastAPI"]
            })
        else:
            projects.append({
                "name": "Full-Stack / ML Application",
                "description": "Engineered core modules and API services for real-time data processing and inference.",
                "technologies": found_skills[:3]
            })

    # Clean project descriptions
    for p in projects:
        p["description"] = p["description"].strip()[:240]
        # match tech
        p["technologies"] = [s for s in found_skills if s.lower() in p["description"].lower() or s.lower() in p["name"].lower()]
        if not p["technologies"]:
            p["technologies"] = found_skills[:3]

    role_reqs = [
        f"Solid proficiency in core {found_skills[0] if found_skills else 'programming'} and software architecture",
        f"Hands-on experience delivering projects aligned with {target_role}",
        "Capability to articulate engineering trade-offs, testing methodology, and optimization",
        "Clear technical communication and team collaboration"
    ]

    return {
        "candidate_name": candidate_name,
        "target_role": target_role,
        "summary": f"{candidate_name} applying for {target_role}. Key background spans {', '.join(found_skills[:5])}.",
        "projects": projects[:3],
        "skills": found_skills[:12],
        "role_requirements": role_reqs
    }


def generate_fallback_interview_plan(extracted: Dict[str, Any]) -> InterviewPlan:
    name = extracted["candidate_name"]
    role = extracted["target_role"]
    projects = extracted["projects"]
    skills = extracted["skills"]

    primary_project = projects[0]["name"] if projects else "your key project"
    primary_tech = skills[0] if skills else "Python"
    secondary_tech = skills[1] if len(skills) > 1 else "REST APIs"

    q_items = [
        QuestionItem(
            id=1,
            area="Projects",
            question=f"Could you walk me through the architecture of your '{primary_project}', specifically how data flows through the system?",
            target_topic=f"Architecture of {primary_project}",
            context_note=f"Assesses candidate's design clarity on their resume project {primary_project}.",
            probe_hints=["Components used", "Data pipeline", "API boundaries"]
        ),
        QuestionItem(
            id=2,
            area="Projects",
            question=f"How did you evaluate and test your '{primary_project}' to verify its correctness and reliability?",
            target_topic=f"Testing & Evaluation of {primary_project}",
            context_note="Tests whether candidate knows evaluation metrics, benchmark queries, and test methodology.",
            probe_hints=["Test cases", "Metrics used (accuracy, latency, recall)", "Ground truth"]
        ),
        QuestionItem(
            id=3,
            area="Technical knowledge",
            question=f"In your work with {primary_tech}, how do you handle asynchronous tasks or high-concurrency requests to maintain low latency?",
            target_topic=f"{primary_tech} Concurrency & Performance",
            context_note=f"Assesses technical depth in {primary_tech} required for an {role}.",
            probe_hints=["Async/await", "Worker threads / event loops", "Caching or indexing"]
        ),
        QuestionItem(
            id=4,
            area="Technical knowledge",
            question=f"When designing systems using {secondary_tech}, what key engineering trade-offs do you evaluate before picking a specific library or framework?",
            target_topic=f"{secondary_tech} Architectural Trade-offs",
            context_note="Assesses decision-making rationale and understanding of alternatives.",
            probe_hints=["Latency vs memory", "Complexity vs maintainability", "Benchmark data"]
        ),
        QuestionItem(
            id=5,
            area="Role requirements",
            question=f"For an {role}, suppose an automated pipeline experiences a 3x spike in latency during production. How would you systematically diagnose the root cause?",
            target_topic="Production Debugging & Diagnostics",
            context_note=f"Directly examines real-world job readiness for the target role {role}.",
            probe_hints=["Profiling", "Logging/tracing", "Database vs network vs compute"]
        ),
        QuestionItem(
            id=6,
            area="Behavioral skills",
            question="Tell me about a challenging technical hurdle or disagreement you encountered during a project, and how you resolved it.",
            target_topic="Problem-Solving & Conflict Resolution",
            context_note="Examines collaborative maturity, adaptability, and constructive communication.",
            probe_hints=["Specific incident", "Action taken", "Measurable outcome"]
        )
    ]

    return InterviewPlan(
        candidate_name=name,
        target_role=role,
        summary=extracted["summary"],
        projects=projects,
        skills=skills,
        role_requirements=extracted["role_requirements"],
        questions=q_items
    )


def prepare_interview_plan(candidate_name: str, target_role: str, resume_text: str) -> InterviewPlan:
    """
    Node 1 Implementation:
    Analyzes resume text and target role to generate structured interview plan
    with questions strictly divided into the 4 required areas:
    - Projects
    - Technical knowledge
    - Role requirements
    - Behavioral skills
    """
    client = get_gemini_client()
    heuristic_extracted = extract_candidate_entities_heuristically(resume_text, candidate_name, target_role)

    if not client:
        logger.info("Using high-performance local question generator (Gemini API key not configured or offline).")
        return generate_fallback_interview_plan(heuristic_extracted)

    system_prompt = f"""You are PlaceMe's Senior Technical Interview Architect.
Analyze the candidate's resume and target role. Output STRICT JSON conforming to this schema:
{{
  "candidate_name": "{candidate_name}",
  "target_role": "{target_role}",
  "summary": "2-3 sentence overview of candidate profile",
  "projects": [
     {{"name": "...", "description": "...", "technologies": ["..."]}}
  ],
  "skills": ["..."],
  "role_requirements": ["..."],
  "questions": [
     {{
       "id": 1,
       "area": "Projects" | "Technical knowledge" | "Role requirements" | "Behavioral skills",
       "question": "personalized question text",
       "target_topic": "topic",
       "context_note": "why this question tests the candidate",
       "probe_hints": ["hint 1", "hint 2"]
     }}
  ]
}}

STRICT RULES:
1. You must produce exactly 6 questions distributed across the 4 areas:
   - 2 on "Projects" (directly referencing the projects in the resume)
   - 2 on "Technical knowledge" (tailored to {target_role} and candidate's listed skills)
   - 1 on "Role requirements" (real-world scenario for {target_role})
   - 1 on "Behavioral skills" (collaboration/problem-solving)
2. Questions must be highly personalized. DO NOT use generic questions. Reference their real project names, libraries, and claims.
3. Questions must be neutral, professional, and directly test understanding.
4. Output valid JSON only, without markdown backticks or commentary.
"""

    user_prompt = f"""Candidate Name: {candidate_name}
Target Role: {target_role}

RESUME TEXT:
{resume_text}
"""

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=[system_prompt, user_prompt],
            config={"response_mime_type": "application/json"}
        )
        data = json.loads(response.text)
        # Parse into Pydantic model
        plan = InterviewPlan(**data)
        return plan
    except Exception as exc:
        logger.warning(f"Gemini API call failed ({exc}). Falling back to heuristic generator.")
        return generate_fallback_interview_plan(heuristic_extracted)


# -------------------------------------------------------------
# Node 2: Vague Answer Detection & Follow-up Logic
# -------------------------------------------------------------
VAGUE_TRIGGER_WORDS = [
    "i tested it", "tested it", "i tested", "checked it", "it worked", "it was good",
    "just tested", "worked fine", "used python", "did it myself", "normal way",
    "standard way", "it was easy", "made it faster", "no issues", "i tried", "manual test"
]


def is_answer_heuristically_vague(answer: str, question: str) -> Dict[str, Any]:
    """
    Checks if an answer lacks depth, metrics, or specifics.
    Criteria from brief:
    - Too short (< 15 words)
    - No specifics / technical details
    - No metrics (numbers, %, benchmarks)
    - Direct match with common vague expressions (e.g. 'I tested it')
    """
    clean_answer = answer.strip().lower()
    words = clean_answer.split()
    word_count = len(words)

    # Empty answer
    if word_count == 0:
        return {
            "is_vague": True,
            "reason": "empty_answer",
            "suggestion": "Could you provide an answer to the question?"
        }

    # Direct match with vague triggers
    for trigger in VAGUE_TRIGGER_WORDS:
        if clean_answer == trigger or clean_answer == trigger + "." or clean_answer.startswith(trigger):
            return {
                "is_vague": True,
                "reason": "trigger_phrase",
                "trigger": trigger,
                "suggestion": "Could you elaborate with specific metrics, test cases, or implementation details?"
            }

    # Length check: very short responses (< 10 words)
    has_numbers = bool(re.search(r"\b\d+(\.\d+)?%?\b", clean_answer))
    technical_connectors = ["because", "using", "measured", "implemented", "specifically", "evaluated", "compared", "latency", "benchmark"]
    has_technical_connector = any(tc in clean_answer for tc in technical_connectors)

    if word_count < 12 and not (has_numbers and has_technical_connector):
        return {
            "is_vague": True,
            "reason": "too_short_lacks_substance",
            "suggestion": "Could you expand on the concrete steps or methods you applied?"
        }

    return {"is_vague": False}


def generate_followup_question(
    current_question: str,
    student_answer: str,
    topic: str,
    followup_count: int
) -> Optional[str]:
    """
    Generates a probing follow-up when an answer is vague or shallow.
    Must assess understanding WITHOUT giving away the correct answer or teaching.
    Limits follow-ups to 1 or 2 per question.
    """
    if followup_count >= 2:
        return None

    clean_answer = student_answer.strip().lower()

    # Exact brief scenario:
    # Interviewer: "How did you evaluate your helpdesk chatbot?"
    # Student: "I tested it."
    # Interviewer: "What specific test cases or metrics did you use?"
    if any(phrase in clean_answer for phrase in ["tested it", "i tested", "checked it", "manual test"]):
        return "What specific test cases, metrics, or evaluation criteria did you use to verify it?"

    if any(phrase in clean_answer for phrase in ["made it faster", "optimized it", "faster"]):
        return "What specific latency or throughput metrics did you measure before and after optimization?"

    if any(phrase in clean_answer for phrase in ["used python", "standard library", "wrote code"]):
        return "Which specific modules, data structures, or algorithms did you utilize, and why?"

    client = get_gemini_client()
    if client:
        try:
            prompt = f"""You are PlaceMe AI voice interviewer.
The student was asked: "{current_question}"
The student gave this vague/shallow response: "{student_answer}"

Rules:
1. Ask a targeted, single-sentence follow-up question asking for specific metrics, methodologies, or reasoning.
2. DO NOT reveal the correct answer or teach during the interview.
3. Keep it polite, direct, and under 20 words.
4. Output ONLY the follow-up question text.
"""
            res = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt
            )
            followup = res.text.strip().replace('"', '')
            if followup:
                return followup
        except Exception as exc:
            logger.warning(f"Gemini follow-up generation failed: {exc}")

    # Fallback contextual follow-up
    q_lower = current_question.lower()
    if "evaluate" in q_lower or "test" in q_lower:
        return "What specific test cases or metrics did you use?"
    elif "architecture" in q_lower or "flow" in q_lower:
        return "Could you specify the exact components and how data transitions between them?"
    elif "trade-off" in q_lower or "decision" in q_lower:
        return "What were the concrete trade-offs in terms of performance and implementation complexity?"
    elif "latency" in q_lower or "diagnose" in q_lower or "hurdle" in q_lower:
        return "What exact diagnostic steps or measurable results came out of that?"

    return "Could you share a specific example or measurable detail from your experience with that?"
