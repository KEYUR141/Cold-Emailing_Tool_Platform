from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

engine = create_engine(
    settings.sqlalchemy_database_url,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

PGVECTOR_ENABLED: bool = False


class Base(DeclarativeBase):
    pass


def init_pgvector_extension() -> bool:
    """Enable PostgreSQL pgvector extension and native vector(384) columns + HNSW index.
    Gracefully falls back to PostgreSQL JSONB embedding storage if the host PostgreSQL
    instance does not have the pgvector C-extension installed yet.
    """
    global PGVECTOR_ENABLED
    try:
        with engine.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            conn.execute(text("ALTER TABLE founders ADD COLUMN IF NOT EXISTS embedding vector(384)"))
            conn.execute(text("ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS embedding vector(384)"))
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_founders_embedding_hnsw "
                    "ON founders USING hnsw (embedding vector_cosine_ops)"
                )
            )
        PGVECTOR_ENABLED = True
    except Exception:
        PGVECTOR_ENABLED = False
    return PGVECTOR_ENABLED


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
