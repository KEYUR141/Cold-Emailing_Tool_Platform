import json
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, SessionLocal, engine, init_pgvector_extension
from app.models import Founder
from app.routers import auth, founders, outreach, profile

DATA_FILE = Path(__file__).resolve().parent / "data" / "indian_startups.json"


def seed_founders():
    if not DATA_FILE.exists():
        return
    with DATA_FILE.open("r", encoding="utf-8") as f:
        items = json.load(f)

    db = SessionLocal()
    try:
        existing_pairs = {
            (row.name.lower(), row.company.lower())
            for row in db.query(Founder.name, Founder.company).all()
        }
        added = 0
        for item in items:
            key = (item["name"].lower(), item["company"].lower())
            if key not in existing_pairs:
                db.add(Founder(**item))
                added += 1
        if added:
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    init_pgvector_extension()
    seed_founders()
    yield


app = FastAPI(
    title="FoundrMap — Indian Startup Cold Outreach API",
    description="Open-source, zero-API-key cold outreach platform for Indian startups (Proofr Assignment).",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [
    settings.FRONTEND_URL,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(founders.router)
app.include_router(outreach.router)


@app.get("/api/health")
def health():
    from app import database
    return {
        "status": "ok",
        "service": "foundrmap-backend",
        "db_host": settings.DB_HOST,
        "db_name": settings.DB_NAME,
        "pgvector_enabled": database.PGVECTOR_ENABLED,
    }
