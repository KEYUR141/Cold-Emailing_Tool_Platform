# FoundrMap — Grounded Cold Outreach for Indian Startups

[![React](https://img.shields.io/badge/React-19-20232A?style=flat&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688?style=flat&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![uv](https://img.shields.io/badge/uv-Dependency_Manager-DE5FE9?style=flat)](https://docs.astral.sh/uv/)
[![ONNX](https://img.shields.io/badge/Embeddings-BAAI%2Fbge--small--en--v1.5_(384d)-0044FF?style=flat)](https://huggingface.co/BAAI/bge-small-en-v1.5)
[![Zero API Keys](https://img.shields.io/badge/Paid_API_Cost-%240.00-10B981?style=flat)](#)

An open-source, zero-API-key cold-emailing platform built for reaching out to **Indian startup founders** (inspired by `mpped.com`, built for the Proofr Founding Full-Stack Tech Internship assignment).

---

## Core Features

1. **Add Your Background (CV Parser + Profile):** Upload a PDF/TXT resume (`pypdf`) or edit structured facts (education, past companies, tech stack, interests). Includes a **1-click Demo Account** and **Sample Profile** loader.
2. **Find the Right Founders (Hybrid RAG Ranking):** Ranks **45 curated Indian startup founders** using **60% deterministic commonality scoring** + **40% dense 384-dim cosine similarity** (`BAAI/bge-small-en-v1.5` ONNX stored in PostgreSQL `pgvector`).
3. **Profile View & Live Email Intelligence:** Side-by-side **You ↔ Founder** commonality proof + on-demand founder email pattern generator and **live DNS MX verification** (`dnspython`) with provider detection.
4. **Review & Safe Test Send (+ Anti-AI Humanizer):** Generates short (<120w) cold emails strictly grounded in verified shared facts (highlighted with cobalt underlines), includes an optional **Humanizer (Anti-AI)** pass that strips em-dashes and LLM clichés, and enforces a **hard domain block** so real founders are never emailed.
5. **AI Cost & Token Optimization Telemetry:** Tracks raw vs. pruned RAG context tokens (~93% compression), hallucination guardrail score, vector latency, and `$0.00` vs. commercial LLM equivalent savings per 1,000 founders.
6. **Outreach Pipeline:** Track `Draft` → `Test Sent` → `Replied` → `Follow-up` → `Interview` → `Closed` with notes and Ethereal test-send preview links.

---

## Screenshots

### 1. Workspace Overview & RAG Cost Optimization Engine (`pgvector active`)
![Workspace Overview](docs/screenshots/01-overview.png)

### 2. Add Your Background (PDF Resume Parser & Live Grounded Extraction)
![Profile & Resume Parsing](docs/screenshots/02-profile.png)

### 3. Find the Right Founders (45 Indian Startups Ranked by Hybrid RAG)
![Ranked Founders Directory](docs/screenshots/03-people.png)

### 4. Review & Test-Send Emails (Grounded Spans, Token Telemetry & Anti-AI Humanizer)
![Messages & RAG Telemetry](docs/screenshots/04-messages-telemetry.png)

### 5. Outreach Pipeline (Safe Test-Send Tracking & Ethereal Receipt)
![Outreach Pipeline](docs/screenshots/05-pipeline.png)

---

## Architecture

```text
React 19 + TypeScript + Tailwind v4 (Vite)
        │  REST + JWT Auth
        ▼
FastAPI (Python 3.13, managed via uv)
 ├── pypdf                → Local PDF/TXT resume extraction
 ├── fastembed (ONNX)     → 384d BAAI/bge-small-en-v1.5 embeddings ($0)
 ├── PostgreSQL + pgvector→ Relational data + vector(384) HNSW cosine search
 ├── dnspython            → Live DNS MX lookup & mail provider detection
 ├── RAG Drafter + Humanizer → Fact-pruned synthesis + optional local Ollama
 └── smtplib / Ethereal   → Safe test-send only (blocks founder domains)
```

---

## Local Setup (2 Minutes)

### Prerequisites
- Python 3.11+ & [`uv`](https://docs.astral.sh/uv/)
- Node.js 20+
- PostgreSQL 15+ (with `pgvector` extension recommended; falls back cleanly to PostgreSQL JSONB embeddings if `pgvector` is not installed)

### 1. Backend
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your PostgreSQL DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
# Optional: enable pgvector in your DB via init_pgvector.sql

uv sync
uv run uvicorn app.main:app --reload --port 8000
```
- API Docs: `http://localhost:8000/docs`
- On startup, tables are created, `pgvector` is initialized if available, and all 45 Indian startup founders are auto-seeded from `backend/app/data/indian_startups.json`.

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
- Web App: `http://localhost:5173`
- Click **"Continue with Demo Account"** to test the entire end-to-end flow immediately.

---

## Safety & Ethics
- **Zero real founders contacted:** `POST /api/outreach/test-send` explicitly rejects recipient emails matching any founder's company domain.
- **No TOS-violating scraping:** All 45 Indian startups were curated manually from public directories (YC, Peak XV, Accel, Lightspeed, company websites).
- **Zero secrets in Git:** `.env` files are gitignored; zero commercial LLM API keys are required.
