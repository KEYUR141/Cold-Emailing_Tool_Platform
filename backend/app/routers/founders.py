from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Founder, OutreachRecord, User, UserProfile
from app.schemas import (
    EmailIntelOut,
    EmbeddingMapOut,
    EmbeddingPoint,
    FounderDetailOut,
    FounderSummaryOut,
    UserEmbeddingPoint,
)
from app.services.email_intel import inspect_founder_email_intel
from app.services.matcher import (
    compute_semantic_scores,
    project_embeddings_3d,
    score_founder_for_profile,
)

router = APIRouter(prefix="/api/founders", tags=["founders"])


@router.get("", response_model=list[FounderSummaryOut])
def list_ranked_founders(
    sector: str | None = Query(default=None),
    stage: str | None = Query(default=None),
    city: str | None = Query(default=None),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founders = db.query(Founder).all()
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()

    # Map existing outreach status per founder for this user
    outreach_rows = (
        db.query(OutreachRecord)
        .filter(OutreachRecord.user_id == current_user.id)
        .order_by(OutreachRecord.updated_at.desc())
        .all()
    )
    status_by_founder: dict[int, str] = {}
    for row in outreach_rows:
        if row.founder_id not in status_by_founder:
            status_by_founder[row.founder_id] = row.status

    semantic_scores, _retrieval_meta = compute_semantic_scores(profile, founders, db=db)

    scored: list[dict] = []
    for founder in founders:
        match_score, sem_score, struct_score, primary_conn, reasons = score_founder_for_profile(
            profile, founder, semantic_scores.get(founder.id, 0.5)
        )
        scored.append(
            {
                "founder": founder,
                "match_score": match_score,
                "semantic_score": sem_score,
                "structured_score": struct_score,
                "primary_connection": primary_conn,
                "match_reasons": reasons,
                "outreach_status": status_by_founder.get(founder.id),
            }
        )

    scored.sort(key=lambda x: (x["match_score"], x["structured_score"], x["semantic_score"]), reverse=True)

    # Assign global rank before filtering so rank reflects true standing
    results: list[FounderSummaryOut] = []
    for idx, item in enumerate(scored, start=1):
        f: Founder = item["founder"]
        if sector and sector.lower() not in f.sector.lower():
            continue
        if stage and stage.lower() != f.stage.lower():
            continue
        if city and city.lower() not in f.city.lower():
            continue
        if search:
            q = search.lower().strip()
            haystack = (
                f"{f.name} {f.role} {f.company} {f.sector} {f.city} {f.company_one_liner} "
                f"{' '.join(f.skills_and_focus or [])} {' '.join(f.education or [])}"
            ).lower()
            if q not in haystack:
                continue

        results.append(
            FounderSummaryOut(
                id=f.id,
                rank=idx,
                name=f.name,
                role=f.role,
                company=f.company,
                company_domain=f.company_domain,
                sector=f.sector,
                stage=f.stage,
                city=f.city,
                company_one_liner=f.company_one_liner,
                funding_info=f.funding_info,
                match_score=item["match_score"],
                semantic_score=item["semantic_score"],
                structured_score=item["structured_score"],
                primary_connection=item["primary_connection"],
                match_reasons=item["match_reasons"],
                outreach_status=item["outreach_status"],
            )
        )

    return results


@router.get("/filters")
def get_filter_options(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founders = db.query(Founder).all()
    sectors = sorted({f.sector for f in founders})
    stages = sorted({f.stage for f in founders})
    cities = sorted({f.city for f in founders})
    return {"sectors": sectors, "stages": stages, "cities": cities, "total_founders": len(founders)}


@router.get("/embedding-map", response_model=EmbeddingMapOut)
def get_embedding_map(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founders = db.query(Founder).all()
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()

    user_xyz, founder_coords, variance_pct, meta = project_embeddings_3d(profile, founders, db=db)
    sem_scores, _ = compute_semantic_scores(profile, founders, db=db)

    scored = []
    for f in founders:
        ms, ss, sts, pc, _ = score_founder_for_profile(profile, f, sem_scores.get(f.id, 0.5))
        scored.append((f, ms, ss, sts, pc))
    scored.sort(key=lambda x: (x[1], x[3], x[2]), reverse=True)

    points: list[EmbeddingPoint] = []
    for rank, (f, ms, ss, sts, pc) in enumerate(scored, start=1):
        x, y, z, raw_cos = founder_coords.get(f.id, (0.0, 0.0, 0.0, ss / 100.0))
        points.append(
            EmbeddingPoint(
                id=f.id,
                rank=rank,
                name=f.name,
                role=f.role,
                company=f.company,
                sector=f.sector,
                stage=f.stage,
                city=f.city,
                match_score=ms,
                semantic_score=ss,
                structured_score=sts,
                primary_connection=pc,
                cosine_similarity=raw_cos,
                x=x,
                y=y,
                z=z,
            )
        )

    return EmbeddingMapOut(
        embedding_model=meta.get("embedding_model", "BAAI/bge-small-en-v1.5 (ONNX)"),
        embedding_dimensions=int(meta.get("embedding_dimensions", 384)),
        vector_store=meta.get("vector_store", "PostgreSQL pgvector"),
        pgvector_enabled=bool(meta.get("pgvector_enabled", False)),
        projection_method="SVD Principal Component Analysis (384d -> 3D)",
        variance_explained_percent=variance_pct,
        user_point=UserEmbeddingPoint(
            label=f"{current_user.full_name} (Your Resume)",
            school=profile.school_short_name if profile else None,
            skills_count=len(profile.skills or []) if profile else 0,
            x=user_xyz[0],
            y=user_xyz[1],
            z=user_xyz[2],
        ),
        founder_points=points,
    )


@router.get("/{founder_id}", response_model=FounderDetailOut)
def get_founder_detail(
    founder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founder = db.query(Founder).filter(Founder.id == founder_id).first()
    if not founder:
        raise HTTPException(status_code=404, detail="Founder not found")

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    all_founders = db.query(Founder).all()
    semantic_scores, _retrieval_meta = compute_semantic_scores(profile, all_founders, db=db)

    ranked = []
    for f in all_founders:
        ms, ss, sts, pc, rs = score_founder_for_profile(profile, f, semantic_scores.get(f.id, 0.5))
        ranked.append((f.id, ms, ss, sts, pc, rs))
    ranked.sort(key=lambda x: (x[1], x[3], x[2]), reverse=True)

    rank_pos = 1
    target_tuple = None
    for idx, row in enumerate(ranked, start=1):
        if row[0] == founder.id:
            rank_pos = idx
            target_tuple = row
            break

    outreach = (
        db.query(OutreachRecord)
        .filter(OutreachRecord.user_id == current_user.id, OutreachRecord.founder_id == founder.id)
        .order_by(OutreachRecord.updated_at.desc())
        .first()
    )

    _, match_score, sem_score, struct_score, primary_conn, reasons = target_tuple
    return FounderDetailOut(
        id=founder.id,
        rank=rank_pos,
        name=founder.name,
        role=founder.role,
        company=founder.company,
        company_domain=founder.company_domain,
        website=founder.website,
        linkedin_url=founder.linkedin_url,
        sector=founder.sector,
        stage=founder.stage,
        city=founder.city,
        company_one_liner=founder.company_one_liner,
        funding_info=founder.funding_info,
        education=founder.education or [],
        past_companies=founder.past_companies or [],
        skills_and_focus=founder.skills_and_focus or [],
        bio=founder.bio,
        recent_signal=founder.recent_signal,
        email_pattern_hint=founder.email_pattern_hint,
        match_score=match_score,
        semantic_score=sem_score,
        structured_score=struct_score,
        primary_connection=primary_conn,
        match_reasons=reasons,
        outreach_status=outreach.status if outreach else None,
    )


@router.get("/{founder_id}/email-intel", response_model=EmailIntelOut)
def get_founder_email_intel(
    founder_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founder = db.query(Founder).filter(Founder.id == founder_id).first()
    if not founder:
        raise HTTPException(status_code=404, detail="Founder not found")
    return inspect_founder_email_intel(founder)
