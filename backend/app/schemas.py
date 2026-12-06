from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Auth ----------
class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=6, max_length=100)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: str
    is_demo: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Profile ----------
class UserProfileUpdate(BaseModel):
    school_short_name: str | None = None
    hometown: str | None = None
    short_bio: str | None = None
    education: list[str] = Field(default_factory=list)
    past_companies: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    target_roles: list[str] = Field(default_factory=list)
    preferred_cities: list[str] = Field(default_factory=list)
    preferred_stages: list[str] = Field(default_factory=list)


class UserProfileOut(UserProfileUpdate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    resume_filename: str | None = None
    has_resume: bool = False
    updated_at: datetime


# ---------- Founders & Matching ----------
class MatchReason(BaseModel):
    category: str  # alumni | company | skill | domain | location | semantic
    label: str
    user_fact: str
    founder_fact: str
    weight: float


class FounderSummaryOut(BaseModel):
    id: int
    rank: int
    name: str
    role: str
    company: str
    company_domain: str
    sector: str
    stage: str
    city: str
    company_one_liner: str
    funding_info: str
    match_score: int
    semantic_score: int
    structured_score: int
    primary_connection: str
    match_reasons: list[MatchReason]
    outreach_status: str | None = None


class FounderDetailOut(FounderSummaryOut):
    website: str
    linkedin_url: str | None = None
    education: list[str]
    past_companies: list[str]
    skills_and_focus: list[str]
    bio: str
    recent_signal: str
    email_pattern_hint: str


class EmailPatternCandidate(BaseModel):
    email: str
    pattern: str
    confidence: int


class EmailIntelOut(BaseModel):
    founder_id: int
    founder_name: str
    company: str
    domain: str
    mx_valid: bool
    mx_records: list[str]
    email_provider: str
    candidates: list[EmailPatternCandidate]
    verification_notes: str
    cost_per_1000_estimate: str


# ---------- Outreach & Messaging ----------
ToneType = Literal["direct", "warm", "builder"]
OutreachStatusType = Literal["draft", "test_sent", "replied", "follow_up", "interview", "closed"]


class DraftRequest(BaseModel):
    founder_id: int
    tone: ToneType = "builder"
    use_local_llm: bool = False
    custom_angle: str | None = None


class DraftResponse(BaseModel):
    founder_id: int
    tone: str
    subject: str
    body: str
    highlighted_spans: list[str]
    grounded_facts: list[MatchReason]
    generation_engine: str
    word_count: int


class TestSendRequest(BaseModel):
    founder_id: int
    subject: str = Field(min_length=3, max_length=255)
    body: str = Field(min_length=10)
    tone: ToneType = "builder"
    grounded_facts: list[dict] = Field(default_factory=list)
    generation_engine: str = "rag_grounded"
    test_recipient_email: EmailStr
    mode: Literal["send_test", "save_draft"] = "send_test"
    notes: str | None = None


class OutreachUpdate(BaseModel):
    status: OutreachStatusType | None = None
    notes: str | None = None
    subject: str | None = None
    body: str | None = None


class OutreachOut(BaseModel):
    id: int
    founder_id: int
    founder_name: str
    founder_role: str
    company: str
    sector: str
    city: str
    status: str
    tone: str
    subject: str
    body: str
    grounded_facts: list[dict]
    generation_engine: str
    test_recipient_email: str | None = None
    preview_url: str | None = None
    notes: str | None = None
    sent_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
