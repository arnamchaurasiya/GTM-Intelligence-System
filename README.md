# GTM Intelligence Engine

An AI-powered B2B GTM automation platform that imports, enriches, scores, researches, and synchronises European SMB accounts for security compliance solutions (ISO 27001, SOC 2, GDPR).

Built with **Python, FastAPI, SQLAlchemy, PostgreSQL (with SQLite for local development), Anthropic Claude API (with Google Gemini fallback), HubSpot CRM API, React, TypeScript, Tailwind CSS, Docker, and GitHub Actions**.

## Key Features

1. **Company Intelligence** — Manual creation, CSV import, domain normalisation, exact-domain duplicate prevention, safe public website metadata enrichment, and field-level source provenance (`company_sources`).
2. **Configurable ICP Scoring Engine** — Versioned 100-point framework across 6 dimensions with neutral handling of missing fields, per-factor score breakdown, score history, and live weight editing.
3. **AI Research Agent** — Evidence-backed account research returning strict Pydantic-validated JSON (ISO 27001 / SOC 2 / GDPR relevance, buying triggers, missing information, and confidence). Uses **Anthropic Claude** as primary with automatic fallback to **Google Gemini** (`gemini-3.5-flash-lite`) when unavailable, and a labeled demo mode otherwise.
4. **HubSpot CRM Synchronisation** — Domain-based search and deduplication before creating records, industry enum mapping, allow-listed field updates, sync audit logs, and simulated mode when disconnected.
5. **Reliable Automation** — FastAPI `BackgroundTasks` pipeline runner (`enrich → score → research → sync`) with idempotency keys, retry/backoff, permanent-error handling, job history, manual retry, and health endpoints.

## Architecture

```text
React + TypeScript Dashboard
             |
             v
       FastAPI REST API
  +----------+----------+----------+
  |          |          |          |
Enrichment  ICP      AI Agent   HubSpot
 Service   Scoring  (Claude /   CRM Sync
                     Gemini)
  |          |          |          |
  +----------+----------+----------+
             |
             v
  PostgreSQL (or SQLite local dev)
             |
             v
  Background Job Runner & Audit Logs
```

## Quick Start (Local)

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```
API docs available at `http://localhost:8000/docs`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and click **Load Demo Dataset** on the Dashboard (or upload `sample_companies.csv` in **Company Explorer**).

## Quick Start (Docker Compose)

```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000/docs`

## Running Tests

```bash
cd backend
pytest -v
```
