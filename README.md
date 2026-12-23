# GTM Intelligence Engine

An AI-powered B2B GTM automation platform that imports, enriches, scores, researches, and synchronises European SMB accounts for security compliance solutions (ISO 27001, SOC 2, GDPR).

Built as a clean, practical MVP using **Python, FastAPI, SQLAlchemy, PostgreSQL (SQLite fallback for zero-setup dev), Claude API, React, TypeScript, Tailwind CSS, Docker, and GitHub Actions**.

## Features

1. **Company Intelligence** — Manual creation, CSV import, domain normalisation, duplicate prevention, safe public website metadata enrichment, and field-level source provenance (`company_sources`).
2. **Configurable ICP Scoring Engine** — Versioned 100-point framework across 6 dimensions with explicit unknown handling, per-factor score breakdown, score history, and live weight editing.
3. **Claude Research Agent** — Evidence-backed account research returning strict Pydantic-validated JSON (ISO 27001 / SOC 2 / GDPR relevance, buying triggers, missing information, confidence). Runs in **labeled demo mode** when `ANTHROPIC_API_KEY` is unset.
4. **CRM Synchronisation (HubSpot)** — Domain-based deduplication, allow-listed field updates, sync audit logs, and graceful **simulated mode** when `HUBSPOT_ACCESS_TOKEN` is unset.
5. **Reliable Automation** — FastAPI `BackgroundTasks` pipeline runner with idempotency keys, retry/backoff, permanent error handling, job history, manual retry, and health endpoints.

## Architecture

```text
React + TypeScript Dashboard
             |
             v
       FastAPI REST API
  +----------+----------+----------+
  |          |          |          |
Enrichment  ICP       Claude     HubSpot
 Service   Scoring    Agent      CRM Sync
  |          |          |          |
  +----------+----------+----------+
             |
             v
  PostgreSQL (or SQLite local dev)
             |
             v
  Background Job Runner & Audit Logs
```

## Quick Start (Local — Zero Docker Needed)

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

## Quick Start (Docker Compose with PostgreSQL)

```bash
cp .env.example .env
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000/docs`

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | No | Defaults to `sqlite:///./gtm.db`; Docker Compose sets PostgreSQL. |
| `ANTHROPIC_API_KEY` | No | Enables live Claude API research; falls back to labeled demo mode if unset. |
| `ANTHROPIC_MODEL` | No | Defaults to `claude-3-5-sonnet-20241022`. |
| `HUBSPOT_ACCESS_TOKEN` | No | Enables live HubSpot API v3 sync; falls back to simulated sync if unset. |

## Running Tests

```bash
cd backend
pytest -v
```
