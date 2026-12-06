from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import User, UserProfile
from app.schemas import AuthResponse, UserLogin, UserOut, UserRegister

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _ensure_profile(db: Session, user: User) -> UserProfile:
    if not user.profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
        return profile
    return user.profile


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered")

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        password_hash=hash_password(payload.password),
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    _ensure_profile(db, user)

    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    _ensure_profile(db, user)
    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/demo", response_model=AuthResponse)
def demo_login(db: Session = Depends(get_db)):
    """1-click Demo Guest login so evaluators can test the entire app in 5 seconds."""
    demo_email = "demo@proofr-outreach.local"
    user = db.query(User).filter(User.email == demo_email).first()
    if not user:
        user = User(
            full_name="Aarav Mehta (Demo)",
            email=demo_email,
            password_hash=hash_password("demo_password_not_for_prod"),
            is_demo=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    profile = _ensure_profile(db, user)
    if not profile.skills:
        profile.school_short_name = "IIT Bombay"
        profile.hometown = "Pune"
        profile.resume_filename = "Aarav_Mehta_FullStack_AI_Resume.pdf"
        profile.education = ["IIT Bombay", "B.Tech Computer Science (2026)"]
        profile.past_companies = ["Razorpay (Summer Intern)", "Open Source Contributor"]
        profile.skills = ["React", "TypeScript", "Python", "FastAPI", "PostgreSQL", "RAG", "LLMs", "AI Agents"]
        profile.interests = ["Consumer AI", "DevTools", "FinTech", "Open Source", "Hiring"]
        profile.target_roles = ["Founding Full-Stack Intern", "AI Engineer Intern"]
        profile.preferred_cities = ["Bengaluru", "Mumbai", "Pune", "Remote"]
        profile.preferred_stages = ["Pre-Seed", "Seed", "Series A"]
        profile.short_bio = (
            "Final-year CS builder who ships React + Python AI products end-to-end. "
            "Previously interned at Razorpay and love building fast, frugal consumer AI & developer tools."
        )
        db.commit()

    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)
