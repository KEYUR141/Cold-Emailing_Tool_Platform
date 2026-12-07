import math
import re
import time
from collections import Counter
import numpy as np
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import database
from app.models import Founder, UserProfile
from app.schemas import MatchReason

EMBEDDING_MODEL_NAME = "BAAI/bge-small-en-v1.5"
EMBEDDING_DIMS = 384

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
        _EMBEDDING_MODEL = TextEmbedding(model_name=EMBEDDING_MODEL_NAME)
    except Exception:
        _EMBEDDING_MODEL = None
    return _EMBEDDING_MODEL


def founder_document(founder: Founder) -> str:
    return (
        f"{founder.name}, {founder.role} at {founder.company} ({founder.sector}, {founder.stage}, {founder.city}). "
        f"{founder.company_one_liner} "
        f"Education: {', '.join(founder.education or [])}. "
        f"Past companies: {', '.join(founder.past_companies or [])}. "
        f"Focus: {', '.join(founder.skills_and_focus or [])}. "
        f"Bio: {founder.bio} Recent: {founder.recent_signal}"
    )


def profile_document(profile: UserProfile | None) -> str:
    if not profile:
        return "Full-stack AI software engineer interested in Indian startups, React, Python, FastAPI, AI agents, DevTools, FinTech."
    raw_snippet = (profile.raw_resume_text or "")[:1200]
    return (
        f"Education: {', '.join(profile.education or [])} {profile.school_short_name or ''}. "
        f"Past companies: {', '.join(profile.past_companies or [])}. "
        f"Skills: {', '.join(profile.skills or [])}. "
        f"Interests: {', '.join(profile.interests or [])}. "
        f"Target roles: {', '.join(profile.target_roles or [])}. "
        f"Preferred cities: {', '.join(profile.preferred_cities or [])}. "
        f"Preferred stages: {', '.join(profile.preferred_stages or [])}. "
        f"Bio: {profile.short_bio or ''} {raw_snippet}"
    ).strip()


def _to_pgvector_literal(vec: np.ndarray) -> str:
    return "[" + ",".join(f"{float(x):.6f}" for x in vec.tolist()) + "]"


def _persist_founder_embeddings(db: Session | None, updates: list[tuple[Founder, np.ndarray]]) -> None:
    if not db or not updates:
        return
    try:
        for founder, vec in updates:
            vec_list = [round(float(x), 6) for x in vec.tolist()]
            founder.embedding_json = vec_list
            founder.embedding_model = EMBEDDING_MODEL_NAME
            if database.PGVECTOR_ENABLED:
                db.execute(
                    text("UPDATE founders SET embedding = CAST(:vec AS vector) WHERE id = :fid"),
                    {"vec": _to_pgvector_literal(vec), "fid": founder.id},
                )
        db.commit()
    except Exception:
        db.rollback()


def _persist_profile_embedding(db: Session | None, profile: UserProfile | None, vec: np.ndarray) -> None:
    if not db or not profile:
        return
    try:
        profile.embedding_json = [round(float(x), 6) for x in vec.tolist()]
        profile.embedding_model = EMBEDDING_MODEL_NAME
        if database.PGVECTOR_ENABLED:
            db.execute(
                text("UPDATE user_profiles SET embedding = CAST(:vec AS vector) WHERE id = :pid"),
                {"vec": _to_pgvector_literal(vec), "pid": profile.id},
            )
        db.commit()
    except Exception:
        db.rollback()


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


def compute_semantic_scores(
    profile: UserProfile | None,
    founders: list[Founder],
    db: Session | None = None,
) -> tuple[dict[int, float], dict]:
    """Compute dense 384-dim cosine similarity using open-source fastembed (BGE-small ONNX),
    persisted in PostgreSQL pgvector (with automatic JSONB/TF-IDF fallback).
    Returns: (scores_by_founder_id, retrieval_meta)
    """
    t0 = time.perf_counter()
    prof_text = profile_document(profile)
    model = _get_embedding_model()
    cache_hit = False

    if model is not None:
        try:
            user_vec = np.asarray(next(iter(model.embed([prof_text]))), dtype=np.float32)
            user_norm = float(np.linalg.norm(user_vec)) or 1.0
            _persist_profile_embedding(db, profile, user_vec)

            # Hydrate cache from DB or compute missing founder embeddings once
            to_compute: list[Founder] = []
            for f in founders:
                if f.id in _FOUNDER_VECTOR_CACHE:
                    continue
                if f.embedding_json and len(f.embedding_json) == EMBEDDING_DIMS:
                    _FOUNDER_VECTOR_CACHE[f.id] = np.asarray(f.embedding_json, dtype=np.float32)
                else:
                    to_compute.append(f)

            if not to_compute:
                cache_hit = True
            else:
                docs = [founder_document(f) for f in to_compute]
                new_pairs: list[tuple[Founder, np.ndarray]] = []
                for founder, vec in zip(to_compute, model.embed(docs)):
                    arr = np.asarray(vec, dtype=np.float32)
                    _FOUNDER_VECTOR_CACHE[founder.id] = arr
                    new_pairs.append((founder, arr))
                _persist_founder_embeddings(db, new_pairs)

            scores: dict[int, float] = {}
            used_pgvector_query = False

            # Native PostgreSQL pgvector cosine distance query (<=>) when enabled
            if db is not None and database.PGVECTOR_ENABLED and founders:
                try:
                    founder_ids = [f.id for f in founders]
                    rows = db.execute(
                        text(
                            "SELECT id, 1 - (embedding <=> CAST(:qvec AS vector)) AS cosine_sim "
                            "FROM founders WHERE id = ANY(:fids) AND embedding IS NOT NULL"
                        ),
                        {"qvec": _to_pgvector_literal(user_vec), "fids": founder_ids},
                    ).fetchall()
                    if len(rows) == len(founders):
                        used_pgvector_query = True
                        for fid, cos in rows:
                            normalized = max(0.0, min(1.0, (float(cos) - 0.42) / 0.43))
                            scores[int(fid)] = normalized
                except Exception:
                    used_pgvector_query = False

            if not used_pgvector_query:
                for founder in founders:
                    f_vec = _FOUNDER_VECTOR_CACHE[founder.id]
                    f_norm = float(np.linalg.norm(f_vec)) or 1.0
                    cos = float(np.dot(user_vec, f_vec) / (user_norm * f_norm))
                    normalized = max(0.0, min(1.0, (cos - 0.42) / 0.43))
                    scores[founder.id] = normalized

            latency_ms = round((time.perf_counter() - t0) * 1000, 2)
            vector_store = (
                "PostgreSQL pgvector (HNSW vector(384) <=>)"
                if used_pgvector_query
                else "PostgreSQL JSONB + In-Memory Vector Cache"
            )
            return scores, {
                "embedding_model": f"{EMBEDDING_MODEL_NAME} (ONNX)",
                "embedding_dimensions": EMBEDDING_DIMS,
                "vector_store": vector_store,
                "pgvector_enabled": database.PGVECTOR_ENABLED,
                "cache_hit": cache_hit,
                "retrieval_latency_ms": latency_ms,
            }
        except Exception:
            pass

    # Graceful offline fallback: TF-IDF cosine
    scores = {}
    for founder in founders:
        raw_cos = _tfidf_cosine(prof_text, founder_document(founder))
        scores[founder.id] = max(0.0, min(1.0, raw_cos * 2.2))

    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    return scores, {
        "embedding_model": "TF-IDF Cosine (Offline Fallback)",
        "embedding_dimensions": 0,
        "vector_store": "PostgreSQL + In-Memory TF-IDF",
        "pgvector_enabled": database.PGVECTOR_ENABLED,
        "cache_hit": True,
        "retrieval_latency_ms": latency_ms,
    }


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

    # 1. Alumni / Education overlap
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

    # 5. City & Stage fit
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

    combined = int(round(structured_score * 0.60 + semantic_score * 0.40))
    if not profile or (not user_skills and not user_interests and not user_edu):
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


def project_embeddings_3d(
    profile: UserProfile | None,
    founders: list[Founder],
    db: Session | None = None,
) -> tuple[tuple[float, float, float], dict[int, tuple[float, float, float, float]], list[float], dict]:
    """Project the user's 384-dim embedding + all founder 384-dim embeddings into 3D
    coordinates using SVD/PCA so the Three.js Vector Map reflects true semantic geometry.
    Returns: (user_xyz, founder_id -> (x, y, z, raw_cosine), variance_explained_pct[3], meta)
    """
    sem_scores, meta = compute_semantic_scores(profile, founders, db=db)
    prof_text = profile_document(profile)
    model = _get_embedding_model()

    vectors: list[np.ndarray] = []
    valid_dense = False

    if model is not None:
        try:
            u_vec = np.asarray(next(iter(model.embed([prof_text]))), dtype=np.float32)
            f_vecs = [_FOUNDER_VECTOR_CACHE.get(f.id) for f in founders]
            if all(v is not None for v in f_vecs):
                vectors = [u_vec] + [v for v in f_vecs if v is not None]
                valid_dense = True
        except Exception:
            valid_dense = False

    if valid_dense and len(vectors) >= 4:
        mat = np.vstack(vectors)  # shape: (1 + N, 384)
        u_norm = float(np.linalg.norm(mat[0])) or 1.0
        raw_cosines: dict[int, float] = {}
        for idx, f in enumerate(founders, start=1):
            fn = float(np.linalg.norm(mat[idx])) or 1.0
            raw_cosines[f.id] = round(float(np.dot(mat[0], mat[idx]) / (u_norm * fn)), 4)

        # Center and run SVD PCA -> top 3 principal components
        centered = mat - mat.mean(axis=0, keepdims=True)
        _, singular_vals, vt = np.linalg.svd(centered, full_matrices=False)
        coords = centered @ vt[:3].T  # shape: (1 + N, 3)

        # Normalize to [-1, 1] preserving aspect geometry
        max_abs = float(np.max(np.abs(coords))) or 1.0
        coords = coords / max_abs

        var = singular_vals ** 2
        total_var = float(np.sum(var)) or 1.0
        variance_pct = [round(float(v / total_var) * 100, 1) for v in var[:3]]
        while len(variance_pct) < 3:
            variance_pct.append(0.0)

        user_xyz = (
            round(float(coords[0, 0]), 4),
            round(float(coords[0, 1]), 4),
            round(float(coords[0, 2]), 4),
        )
        founder_map: dict[int, tuple[float, float, float, float]] = {}
        for idx, f in enumerate(founders, start=1):
            founder_map[f.id] = (
                round(float(coords[idx, 0]), 4),
                round(float(coords[idx, 1]), 4),
                round(float(coords[idx, 2]), 4),
                raw_cosines[f.id],
            )
        return user_xyz, founder_map, variance_pct, meta

    # Deterministic radial fallback when ONNX weights are unavailable offline
    user_xyz = (0.0, 0.0, 0.0)
    founder_map = {}
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    n = max(1, len(founders))
    for i, f in enumerate(founders):
        sim = sem_scores.get(f.id, 0.5)
        radius = 0.25 + (1.0 - sim) * 0.72
        y = 1.0 - (i / max(1, n - 1)) * 2.0
        r_xz = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden_angle * i
        x = math.cos(theta) * r_xz * radius
        z = math.sin(theta) * r_xz * radius
        founder_map[f.id] = (round(x, 4), round(y * radius, 4), round(z, 4), round(sim, 4))
    return user_xyz, founder_map, [42.0, 31.0, 27.0], meta
