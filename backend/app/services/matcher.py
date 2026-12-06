import math
import re
from collections import Counter
import numpy as np

from app.models import Founder, UserProfile
from app.schemas import MatchReason

# Lazy-loaded open-source ONNX embedding engine (zero API keys)
_EMBEDDING_MODEL = None
_EMBEDDING_TRIED = False
_FOUNDER_VECTOR_CACHE: dict[int, np.ndarray] = {}


def _get_embedding_model():
    global _EMBEDDING_MODEL, _EMBEDDING_TRIED
    if _EMBEDDING_TRIED:
        return _EMBEDDING_MODEL
    _EMBEDDING_TRIED = True
    try:
        from fastembed import TextEmbedding
        _EMBEDDING_MODEL = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
    except Exception:
        _EMBEDDING_MODEL = None
    return _EMBEDDING_MODEL


def _founder_document(founder: Founder) -> str:
    return (
        f"{founder.name}, {founder.role} at {founder.company} ({founder.sector}, {founder.stage}, {founder.city}). "
        f"{founder.company_one_liner} "
        f"Education: {', '.join(founder.education or [])}. "
        f"Past companies: {', '.join(founder.past_companies or [])}. "
        f"Focus: {', '.join(founder.skills_and_focus or [])}. "
        f"Bio: {founder.bio} Recent: {founder.recent_signal}"
    )


def _profile_document(profile: UserProfile | None) -> str:
    if not profile:
        return "Full-stack AI software engineer interested in Indian startups, React, Python, FastAPI, AI agents, DevTools, FinTech."
    return (
        f"Education: {', '.join(profile.education or [])} {profile.school_short_name or ''}. "
        f"Past companies: {', '.join(profile.past_companies or [])}. "
        f"Skills: {', '.join(profile.skills or [])}. "
        f"Interests: {', '.join(profile.interests or [])}. "
        f"Target roles: {', '.join(profile.target_roles or [])}. "
        f"Preferred cities: {', '.join(profile.preferred_cities or [])}. "
        f"Preferred stages: {', '.join(profile.preferred_stages or [])}. "
        f"Bio: {profile.short_bio or ''}"
    )


def _tfidf_cosine(text_a: str, text_b: str) -> float:
    tokens_a = re.findall(r"[a-z0-9+#.]{2,}", text_a.lower())
    tokens_b = re.findall(r"[a-z0-9+#.]{2,}", text_b.lower())
    if not tokens_a or not tokens_b:
        return 0.0
    ca, cb = Counter(tokens_a), Counter(tokens_b)
    common = set(ca.keys()) & set(cb.keys())
    dot = sum(ca[t] * cb[t] for t in common)
    norm_a = math.sqrt(sum(v * v for v in ca.values()))
    norm_b = math.sqrt(sum(v * v for v in cb.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def compute_semantic_scores(profile: UserProfile | None, founders: list[Founder]) -> dict[int, float]:
    """Compute dense vector cosine similarity using open-source fastembed (BGE-small ONNX),
    falling back gracefully to TF-IDF cosine if model weights are unavailable offline."""
    profile_text = _profile_document(profile)
    model = _get_embedding_model()

    if model is not None:
        try:
            user_vec = next(iter(model.embed([profile_text])))
            user_vec = np.asarray(user_vec, dtype=np.float32)
            user_norm = float(np.linalg.norm(user_vec)) or 1.0

            missing = [f for f in founders if f.id not in _FOUNDER_VECTOR_CACHE]
            if missing:
                docs = [_founder_document(f) for f in missing]
                for founder, vec in zip(missing, model.embed(docs)):
                    _FOUNDER_VECTOR_CACHE[founder.id] = np.asarray(vec, dtype=np.float32)

            scores: dict[int, float] = {}
            for founder in founders:
                f_vec = _FOUNDER_VECTOR_CACHE[founder.id]
                f_norm = float(np.linalg.norm(f_vec)) or 1.0
                cos = float(np.dot(user_vec, f_vec) / (user_norm * f_norm))
                # BGE cosine typically lies in [0.45, 0.88]; normalize cleanly to [0, 1]
                normalized = max(0.0, min(1.0, (cos - 0.42) / 0.43))
                scores[founder.id] = normalized
            return scores
        except Exception:
            pass

    # Fallback: TF-IDF cosine
    scores = {}
    for founder in founders:
        raw_cos = _tfidf_cosine(profile_text, _founder_document(founder))
        scores[founder.id] = max(0.0, min(1.0, raw_cos * 2.2))
    return scores


def _normalize_list(items: list[str] | None) -> list[str]:
    return [i.strip() for i in (items or []) if i and i.strip()]


def score_founder_for_profile(
    profile: UserProfile | None,
    founder: Founder,
    semantic_ratio: float,
) -> tuple[int, int, int, str, list[MatchReason]]:
    """Hybrid RAG matcher: combines dense semantic similarity (40%) with
    explainable structured commonality scoring (60%)."""
    reasons: list[MatchReason] = []
    structured_points = 0.0

    user_edu = _normalize_list(profile.education if profile else [])
    if profile and profile.school_short_name and profile.school_short_name not in user_edu:
        user_edu.append(profile.school_short_name)
    user_companies = _normalize_list(profile.past_companies if profile else [])
    user_skills = _normalize_list(profile.skills if profile else [])
    user_interests = _normalize_list(profile.interests if profile else [])
    user_cities = _normalize_list(profile.preferred_cities if profile else [])
    user_stages = _normalize_list(profile.preferred_stages if profile else [])

    founder_edu = _normalize_list(founder.education)
    founder_companies = _normalize_list(founder.past_companies)
    founder_focus = _normalize_list(founder.skills_and_focus)

    # 1. Alumni / Education overlap (highest warm-intro signal)
    for ue in user_edu:
        for fe in founder_edu:
            if ue.lower() in fe.lower() or fe.lower() in ue.lower():
                structured_points += 26
                reasons.append(
                    MatchReason(
                        category="alumni",
                        label=f"Shared Alma Mater: {fe}",
                        user_fact=ue,
                        founder_fact=fe,
                        weight=26,
                    )
                )
                break

    # 2. Past Company overlap
    for uc in user_companies:
        for fc in founder_companies:
            if uc.lower() in fc.lower() or fc.lower() in uc.lower():
                structured_points += 22
                reasons.append(
                    MatchReason(
                        category="company",
                        label=f"Shared Past Org: {fc}",
                        user_fact=uc,
                        founder_fact=fc,
                        weight=22,
                    )
                )
                break

    # 3. Tech Stack & Skills overlap
    matched_skills: list[str] = []
    for us in user_skills:
        for ff in founder_focus:
            if us.lower() == ff.lower() or us.lower() in ff.lower() or ff.lower() in us.lower():
                if ff not in matched_skills:
                    matched_skills.append(ff)
    if matched_skills:
        pts = min(28, 10 + len(matched_skills) * 6)
        structured_points += pts
        reasons.append(
            MatchReason(
                category="skill",
                label=f"Overlapping Stack: {', '.join(matched_skills[:3])}",
                user_fact=", ".join(matched_skills[:3]),
                founder_fact=f"{founder.company} builds with {', '.join(matched_skills[:3])}",
                weight=pts,
            )
        )

    # 4. Sector / Domain Interest overlap
    founder_domain_blob = f"{founder.sector} {founder.company_one_liner} {' '.join(founder_focus)}".lower()
    matched_interests = [ui for ui in user_interests if ui.lower() in founder_domain_blob]
    if matched_interests:
        pts = min(20, 8 + len(matched_interests) * 6)
        structured_points += pts
        reasons.append(
            MatchReason(
                category="domain",
                label=f"Domain Fit: {', '.join(matched_interests[:2])}",
                user_fact=", ".join(matched_interests[:2]),
                founder_fact=f"{founder.company} ({founder.sector})",
                weight=pts,
            )
        )

    # 5. City & Stage preference fit
    if any(c.lower() in founder.city.lower() for c in user_cities):
        structured_points += 8
        reasons.append(
            MatchReason(
                category="location",
                label=f"Preferred Hub: {founder.city}",
                user_fact=founder.city,
                founder_fact=f"Based in {founder.city}",
                weight=8,
            )
        )

    if any(st.lower() in founder.stage.lower() for st in user_stages):
        structured_points += 7
        reasons.append(
            MatchReason(
                category="stage",
                label=f"Target Stage: {founder.stage}",
                user_fact=founder.stage,
                founder_fact=f"{founder.company} is {founder.stage}",
                weight=7,
            )
        )

    structured_score = int(min(100, structured_points))
    semantic_score = int(round(semantic_ratio * 100))

    # Hybrid weighted score
    combined = int(round(structured_score * 0.60 + semantic_score * 0.40))
    if not profile or (not user_skills and not user_interests and not user_edu):
        # Baseline ranking before profile is filled
        combined = max(52, min(84, int(round(semantic_score * 0.7 + 28))))

    if not reasons:
        reasons.append(
            MatchReason(
                category="semantic",
                label=f"Semantic Profile Fit ({founder.sector})",
                user_fact="Overall engineering background",
                founder_fact=f"{founder.company} — {founder.sector}",
                weight=round(semantic_ratio * 40, 1),
            )
        )

    reasons.sort(key=lambda r: r.weight, reverse=True)
    primary_connection = reasons[0].label
    return min(99, max(35, combined)), semantic_score, structured_score, primary_connection, reasons
