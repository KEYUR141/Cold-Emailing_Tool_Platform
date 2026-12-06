from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

JSONType = JSON().with_variant(JSONB, "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    profile: Mapped["UserProfile"] = relationship(
        "UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    outreach_records: Mapped[list["OutreachRecord"]] = relationship(
        "OutreachRecord", back_populates="user", cascade="all, delete-orphan"
    )


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    resume_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    raw_resume_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    school_short_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    hometown: Mapped[str | None] = mapped_column(String(150), nullable=True)
    short_bio: Mapped[str | None] = mapped_column(Text, nullable=True)

    education: Mapped[list] = mapped_column(JSONType, default=list)
    past_companies: Mapped[list] = mapped_column(JSONType, default=list)
    skills: Mapped[list] = mapped_column(JSONType, default=list)
    interests: Mapped[list] = mapped_column(JSONType, default=list)
    target_roles: Mapped[list] = mapped_column(JSONType, default=list)
    preferred_cities: Mapped[list] = mapped_column(JSONType, default=list)
    preferred_stages: Mapped[list] = mapped_column(JSONType, default=list)
    embedding_json: Mapped[list | None] = mapped_column(JSONType, nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(100), nullable=True)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship("User", back_populates="profile")


class Founder(Base):
    __tablename__ = "founders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(150), nullable=False)
    company: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    company_domain: Mapped[str] = mapped_column(String(150), nullable=False)
    website: Mapped[str] = mapped_column(String(255), nullable=False)
    linkedin_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    sector: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    stage: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    company_one_liner: Mapped[str] = mapped_column(Text, nullable=False)
    funding_info: Mapped[str] = mapped_column(String(255), nullable=False)

    education: Mapped[list] = mapped_column(JSONType, default=list)
    past_companies: Mapped[list] = mapped_column(JSONType, default=list)
    skills_and_focus: Mapped[list] = mapped_column(JSONType, default=list)
    bio: Mapped[str] = mapped_column(Text, nullable=False)
    recent_signal: Mapped[str] = mapped_column(Text, nullable=False)
    email_pattern_hint: Mapped[str] = mapped_column(String(80), default="first@domain")
    embedding_json: Mapped[list | None] = mapped_column(JSONType, nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(100), nullable=True)

    outreach_records: Mapped[list["OutreachRecord"]] = relationship(
        "OutreachRecord", back_populates="founder", cascade="all, delete-orphan"
    )


class OutreachRecord(Base):
    __tablename__ = "outreach_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    founder_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("founders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(40), default="draft", nullable=False, index=True)
    tone: Mapped[str] = mapped_column(String(40), default="builder", nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    grounded_facts: Mapped[list] = mapped_column(JSONType, default=list)
    rag_telemetry: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    generation_engine: Mapped[str] = mapped_column(String(60), default="rag_grounded")

    test_recipient_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    preview_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship("User", back_populates="outreach_records")
    founder: Mapped["Founder"] = relationship("Founder", back_populates="outreach_records")
