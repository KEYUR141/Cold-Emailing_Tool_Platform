import httpx
from app.config import settings
from app.models import Founder, User, UserProfile
from app.schemas import DraftResponse, MatchReason


def _first_name(full_name: str) -> str:
    return (full_name or "").strip().split()[0] if full_name else "there"


def _build_grounded_hook(founder: Founder, reasons: list[MatchReason]) -> tuple[str, str]:
    """Returns (subject_hook, body_hook_sentence) strictly derived from verified MatchReasons."""
    top = reasons[0] if reasons else None
    if not top:
        return (
            f"{founder.sector} builder",
            f"I have been following what you are building at {founder.company} in {founder.sector}.",
        )

    if top.category == "alumni":
        return (
            f"{top.founder_fact} Alum",
            f"Fellow {top.founder_fact} builder here — I noticed your journey from {top.founder_fact} to building {founder.company}.",
        )
    if top.category == "company":
        return (
            f"Ex-{top.founder_fact} Connection",
            f"I saw we share {top.founder_fact} in our background, and I have been closely tracking your work at {founder.company}.",
        )
    if top.category == "skill":
        return (
            f"{top.user_fact} Builder",
            f"I build full-stack products with {top.user_fact}, which caught my eye given {founder.company}'s focus on {founder.sector}.",
        )
    if top.category == "domain":
        return (
            f"{top.user_fact} Enthusiast",
            f"I spend most of my time building in {top.user_fact}, so {founder.company}'s work immediately stood out to me.",
        )
    return (
        f"{founder.sector} Builder",
        f"I have been following {founder.company}'s work in {founder.sector} out of {founder.city}.",
    )


def _try_ollama_rewrite(
    user: User,
    profile: UserProfile | None,
    founder: Founder,
    reasons: list[MatchReason],
    tone: str,
    custom_angle: str | None,
) -> tuple[str, str] | None:
    """Optional open-source local LLM (Ollama) RAG-grounded email generation (zero API keys)."""
    facts_block = "\n".join(
        f"- {r.label} (User: {r.user_fact} | Founder: {r.founder_fact})" for r in reasons[:4]
    )
    prompt = f"""Write a concise cold email (<110 words) from {user.full_name} to {founder.name} ({founder.role} at {founder.company}).
Tone: {tone}.
STRICT RULE: Use ONLY the verified facts below. Do NOT invent metrics, degrees, or past jobs.

Verified shared facts:
{facts_block}

Founder recent signal: {founder.recent_signal}
User background: {profile.short_bio if profile and profile.short_bio else 'Full-stack software builder'}
Extra angle: {custom_angle or 'Interested in contributing as a full-stack / AI intern'}

Output format:
SUBJECT: <short subject line>
BODY:
<email body>"""

    try:
        resp = httpx.post(
            f"{settings.OLLAMA_BASE_URL}/api/generate",
            json={"model": settings.OLLAMA_MODEL, "prompt": prompt, "stream": False},
            timeout=8.0,
        )
        if resp.status_code != 200:
            return None
        text = resp.json().get("response", "").strip()
        if "SUBJECT:" in text and "BODY:" in text:
            subj_part, body_part = text.split("BODY:", 1)
            subject = subj_part.replace("SUBJECT:", "").strip()
            body = body_part.strip()
            if subject and body:
                return subject[:200], body
    except Exception:
        return None
    return None


def generate_personalized_draft(
    user: User,
    profile: UserProfile | None,
    founder: Founder,
    reasons: list[MatchReason],
    tone: str = "builder",
    use_local_llm: bool = False,
    custom_angle: str | None = None,
) -> DraftResponse:
    founder_first = _first_name(founder.name)
    user_skills = (profile.skills or [])[:3] if profile else []
    school = (profile.school_short_name if profile and profile.school_short_name else None) or (
        profile.education[0] if profile and profile.education else None
    )
    target_role = (
        profile.target_roles[0]
        if profile and profile.target_roles
        else "Full-Stack / AI Intern"
    )

    subject_hook, hook_sentence = _build_grounded_hook(founder, reasons)
    signal_sentence = f"Especially loved seeing {founder.company}'s recent momentum: {founder.recent_signal[0].lower() + founder.recent_signal[1:]}"

    highlighted_spans = [hook_sentence, signal_sentence]

    if use_local_llm:
        ollama_result = _try_ollama_rewrite(user, profile, founder, reasons, tone, custom_angle)
        if ollama_result:
            subj, body = ollama_result
            return DraftResponse(
                founder_id=founder.id,
                tone=tone,
                subject=subj,
                body=body,
                highlighted_spans=[r.user_fact for r in reasons[:2] if r.user_fact in body],
                grounded_facts=reasons[:4],
                generation_engine=f"ollama:{settings.OLLAMA_MODEL}",
                word_count=len(body.split()),
            )

    # RAG-Grounded Instant Synthesis (zero API keys, zero hallucinations)
    if tone == "direct":
        subject = f"{subject_hook} | {target_role} at {founder.company}"
        cred_line = (
            f"I ship end-to-end with {', '.join(user_skills)}"
            if user_skills
            else "I ship full-stack web and AI products end-to-end"
        )
        if school:
            cred_line += f" ({school})"
        cred_line += "."
        angle_line = f"\n\n{custom_angle.strip()}" if custom_angle and custom_angle.strip() else ""
        body = (
            f"Hi {founder_first},\n\n"
            f"{hook_sentence} {signal_sentence}\n\n"
            f"{cred_line} Would love to contribute to {founder.company} as a {target_role} and can share a quick 2-minute demo of what I've shipped.{angle_line}\n\n"
            f"Open to a brief 10-minute chat this week?\n\n"
            f"Best,\n{user.full_name}"
        )
    elif tone == "warm":
        subject = f"Quick hello from a {subject_hook} — big fan of {founder.company}"
        cred_line = (
            f"Lately I have been building projects using {', '.join(user_skills)}"
            if user_skills
            else "Lately I have been building full-stack AI tools"
        )
        if school:
            cred_line += f" while studying at {school}"
        cred_line += "."
        angle_line = f" {custom_angle.strip()}" if custom_angle and custom_angle.strip() else ""
        body = (
            f"Hi {founder_first},\n\n"
            f"Hope your week is going well! {hook_sentence} {signal_sentence}\n\n"
            f"{cred_line}{angle_line} I'd love to learn where the engineering team needs the most leverage right now and see if I could help out as a {target_role}.\n\n"
            f"Even a short reply or pointer to the right person would mean a lot.\n\n"
            f"Warmly,\n{user.full_name}"
        )
    else:  # builder (default)
        subject = f"{subject_hook} — built something relevant for {founder.company}"
        cred_line = (
            f"I'm a hands-on builder ({', '.join(user_skills)})"
            if user_skills
            else "I'm a hands-on full-stack & AI builder"
        )
        if school:
            cred_line += f" from {school}"
        cred_line += f" who loves working directly on early-stage product problems."
        angle_line = f"\n\n{custom_angle.strip()}" if custom_angle and custom_angle.strip() else ""
        body = (
            f"Hi {founder_first},\n\n"
            f"{hook_sentence}\n\n"
            f"{signal_sentence} {cred_line}{angle_line}\n\n"
            f"I'd love to jump in as a {target_role} at {founder.company} — happy to send over a quick Loom or build a small prototype for a problem on your roadmap.\n\n"
            f"Worth a quick 10-minute conversation?\n\n"
            f"Best,\n{user.full_name}"
        )

    return DraftResponse(
        founder_id=founder.id,
        tone=tone,
        subject=subject,
        body=body,
        highlighted_spans=highlighted_spans,
        grounded_facts=reasons[:4],
        generation_engine="rag_grounded_v1",
        word_count=len(body.split()),
    )
