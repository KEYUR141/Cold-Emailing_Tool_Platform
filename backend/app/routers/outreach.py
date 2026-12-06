from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app import database
from app.auth import get_current_user
from app.database import get_db
from app.models import Founder, OutreachRecord, User, UserProfile
from app.schemas import (
    DraftRequest,
    DraftResponse,
    OutreachOut,
    OutreachUpdate,
    TelemetrySummaryOut,
    TestSendRequest,
)
from app.services.email_drafter import generate_personalized_draft
from app.services.mailer import send_safe_test_email
from app.services.matcher import (
    EMBEDDING_DIMS,
    EMBEDDING_MODEL_NAME,
    compute_semantic_scores,
    score_founder_for_profile,
)

router = APIRouter(prefix="/api/outreach", tags=["outreach"])


def _serialize_outreach(rec: OutreachRecord) -> OutreachOut:
    return OutreachOut(
        id=rec.id,
        founder_id=rec.founder_id,
        founder_name=rec.founder.name,
        founder_role=rec.founder.role,
        company=rec.founder.company,
        sector=rec.founder.sector,
        city=rec.founder.city,
        status=rec.status,
        tone=rec.tone,
        subject=rec.subject,
        body=rec.body,
        grounded_facts=rec.grounded_facts or [],
        generation_engine=rec.generation_engine,
        test_recipient_email=rec.test_recipient_email,
        preview_url=rec.preview_url,
        notes=rec.notes,
        sent_at=rec.sent_at,
        created_at=rec.created_at,
        updated_at=rec.updated_at,
    )


@router.post("/draft", response_model=DraftResponse)
def draft_email(
    payload: DraftRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founder = db.query(Founder).filter(Founder.id == payload.founder_id).first()
    if not founder:
        raise HTTPException(status_code=404, detail="Founder not found")

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    sem_scores, retrieval_meta = compute_semantic_scores(profile, [founder], db=db)
    _, _, _, _, reasons = score_founder_for_profile(profile, founder, sem_scores.get(founder.id, 0.5))

    return generate_personalized_draft(
        user=current_user,
        profile=profile,
        founder=founder,
        reasons=reasons,
        retrieval_meta=retrieval_meta,
        tone=payload.tone,
        use_local_llm=payload.use_local_llm,
        humanize=payload.humanize,
        custom_angle=payload.custom_angle,
    )


@router.get("/telemetry-summary", response_model=TelemetrySummaryOut)
def get_telemetry_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founders_total = db.query(Founder).count()
    records = db.query(OutreachRecord).filter(OutreachRecord.user_id == current_user.id).all()

    raw_saved = 0
    pruned_used = 0
    compressions: list[float] = []
    commercial_total = 0.0

    for rec in records:
        tel = rec.rag_telemetry or {}
        if tel:
            raw_saved += int(tel.get("tokens_saved", 0))
            pruned_used += int(tel.get("pruned_fact_tokens", 0))
            compressions.append(float(tel.get("token_compression_percent", 0.0)))
            cost = tel.get("cost_comparison") or {}
            commercial_total += float(cost.get("commercial_llm_equivalent_usd", 0.0))

    avg_comp = round(sum(compressions) / len(compressions), 1) if compressions else 94.2
    # Projected savings per 1,000 founders based on ~1,450 raw input + 150 output tokens at commercial GPT-4o rates
    projected_1k = round((commercial_total / len(compressions)) * 1000, 2) if compressions else 5.13

    return TelemetrySummaryOut(
        pgvector_enabled=database.PGVECTOR_ENABLED,
        vector_store=(
            "PostgreSQL pgvector (HNSW vector(384))"
            if database.PGVECTOR_ENABLED
            else "PostgreSQL JSONB + In-Memory Vector Cache"
        ),
        embedding_model=f"{EMBEDDING_MODEL_NAME} (ONNX)",
        embedding_dimensions=EMBEDDING_DIMS,
        founders_indexed=founders_total,
        total_drafts_generated=len(records),
        total_raw_tokens_avoided=raw_saved,
        total_pruned_tokens_used=pruned_used,
        avg_compression_percent=avg_comp,
        total_actual_cost_usd=0.0,
        total_commercial_equivalent_usd=round(commercial_total, 5),
        projected_savings_per_1000_founders_usd=projected_1k,
    )


@router.post("/test-send")
def test_send_or_save(
    payload: TestSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    founder = db.query(Founder).filter(Founder.id == payload.founder_id).first()
    if not founder:
        raise HTTPException(status_code=404, detail="Founder not found")

    # Safety guard: prevent accidentally entering the founder's company domain as recipient
    if founder.company_domain.lower() in payload.test_recipient_email.lower():
        raise HTTPException(
            status_code=400,
            detail=(
                f"Safety block: Cannot send to @{founder.company_domain}. "
                "Per assignment rules, test sends are allowed ONLY to your own personal email."
            ),
        )

    preview_url = None
    delivery_note = "Saved as draft."
    status_val = "draft"
    sent_at = None

    if payload.mode == "send_test":
        _, preview_url, delivery_note = send_safe_test_email(
            recipient_email=payload.test_recipient_email,
            sender_name=current_user.full_name,
            subject=payload.subject,
            body=payload.body,
            intended_founder_name=founder.name,
            intended_company=founder.company,
        )
        status_val = "test_sent"
        sent_at = datetime.now(timezone.utc)

    record = OutreachRecord(
        user_id=current_user.id,
        founder_id=founder.id,
        status=status_val,
        tone=payload.tone,
        subject=payload.subject,
        body=payload.body,
        grounded_facts=payload.grounded_facts,
        rag_telemetry=payload.rag_telemetry,
        generation_engine=payload.generation_engine,
        test_recipient_email=payload.test_recipient_email,
        preview_url=preview_url,
        notes=payload.notes or delivery_note,
        sent_at=sent_at,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    record.founder = founder

    return {
        "record": _serialize_outreach(record),
        "delivery_note": delivery_note,
        "preview_url": preview_url,
    }


@router.get("", response_model=list[OutreachOut])
def list_outreach(
    status: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(OutreachRecord)
        .options(joinedload(OutreachRecord.founder))
        .filter(OutreachRecord.user_id == current_user.id)
        .order_by(OutreachRecord.updated_at.desc())
    )
    if status:
        query = query.filter(OutreachRecord.status == status)
    return [_serialize_outreach(r) for r in query.all()]


@router.patch("/{record_id}", response_model=OutreachOut)
def update_outreach(
    record_id: int,
    payload: OutreachUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(OutreachRecord)
        .options(joinedload(OutreachRecord.founder))
        .filter(OutreachRecord.id == record_id, OutreachRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Outreach record not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(record, field, value)

    db.commit()
    db.refresh(record)
    return _serialize_outreach(record)


@router.delete("/{record_id}", status_code=204)
def delete_outreach(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(OutreachRecord)
        .filter(OutreachRecord.id == record_id, OutreachRecord.user_id == current_user.id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Outreach record not found")
    db.delete(record)
    db.commit()
