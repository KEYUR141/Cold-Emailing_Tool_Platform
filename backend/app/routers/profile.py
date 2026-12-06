from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User, UserProfile
from app.schemas import UserProfileOut, UserProfileUpdate
from app.services.cv_parser import extract_text_from_pdf, parse_resume_facts

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _get_or_create_profile(db: Session, user: User) -> UserProfile:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _to_out(profile: UserProfile) -> UserProfileOut:
    return UserProfileOut(
        id=profile.id,
        user_id=profile.user_id,
        resume_filename=profile.resume_filename,
        has_resume=bool(profile.resume_filename or profile.raw_resume_text),
        school_short_name=profile.school_short_name,
        hometown=profile.hometown,
        short_bio=profile.short_bio,
        education=profile.education or [],
        past_companies=profile.past_companies or [],
        skills=profile.skills or [],
        interests=profile.interests or [],
        target_roles=profile.target_roles or [],
        preferred_cities=profile.preferred_cities or [],
        preferred_stages=profile.preferred_stages or [],
        updated_at=profile.updated_at,
    )


@router.get("", response_model=UserProfileOut)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    return _to_out(profile)


@router.put("", response_model=UserProfileOut)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    for field, value in payload.model_dump().items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return _to_out(profile)


@router.post("/upload-cv", response_model=UserProfileOut)
async def upload_cv(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    filename = (file.filename or "resume.pdf").strip()
    lower_name = filename.lower()
    if not (lower_name.endswith(".pdf") or lower_name.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Please upload a PDF or TXT resume file.")

    file_bytes = await file.read()
    if len(file_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Resume file must be under 5 MB.")

    try:
        if lower_name.endswith(".pdf"):
            raw_text = extract_text_from_pdf(file_bytes)
        else:
            raw_text = file_bytes.decode("utf-8", errors="ignore")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse resume: {exc}")

    if not raw_text.strip():
        raise HTTPException(
            status_code=400,
            detail="No readable text found in the uploaded file. Try a text-based PDF or fill the form directly.",
        )

    facts = parse_resume_facts(raw_text)
    profile = _get_or_create_profile(db, current_user)
    profile.resume_filename = filename
    profile.raw_resume_text = raw_text[:15000]
    profile.school_short_name = facts["school_short_name"] or profile.school_short_name
    profile.hometown = facts["hometown"] or profile.hometown
    profile.short_bio = facts["short_bio"]
    profile.education = facts["education"]
    profile.past_companies = facts["past_companies"]
    profile.skills = facts["skills"]
    profile.interests = facts["interests"]
    profile.target_roles = facts["target_roles"]
    profile.preferred_cities = facts["preferred_cities"]
    profile.preferred_stages = facts["preferred_stages"]

    db.commit()
    db.refresh(profile)
    return _to_out(profile)


@router.post("/load-sample", response_model=UserProfileOut)
def load_sample_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    profile.resume_filename = "Sample_FullStack_AI_Builder_CV.pdf"
    profile.school_short_name = "IIT Bombay"
    profile.hometown = "Pune"
    profile.education = ["IIT Bombay", "B.Tech Computer Science (2026)"]
    profile.past_companies = ["Razorpay (Summer Intern)", "Open Source Maintainer"]
    profile.skills = ["React", "TypeScript", "Python", "FastAPI", "PostgreSQL", "RAG", "LLMs", "AI Agents", "Docker"]
    profile.interests = ["Consumer AI", "DevTools", "FinTech", "Open Source", "CareerTech", "Hiring"]
    profile.target_roles = ["Founding Full-Stack Intern", "AI Engineer Intern"]
    profile.preferred_cities = ["Bengaluru", "Mumbai", "Pune", "Remote"]
    profile.preferred_stages = ["Pre-Seed", "Seed", "Series A"]
    profile.short_bio = (
        "Full-stack & AI builder shipping React + Python apps, RAG pipelines, and developer tools. "
        "Looking for high-agency early-stage Indian startups."
    )
    db.commit()
    db.refresh(profile)
    return _to_out(profile)
