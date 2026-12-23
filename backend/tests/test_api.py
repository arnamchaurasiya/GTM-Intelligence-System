from __future__ import annotations

import io
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Isolate tests on a temporary SQLite database before importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["HUBSPOT_ACCESS_TOKEN"] = ""

from app.main import app  # noqa: E402
from app.services.domain import is_valid_domain, normalize_domain  # noqa: E402


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def test_domain_normalization():
    assert normalize_domain("https://www.Example.DE/about") == "example.de"
    assert normalize_domain("http://acme.fr/") == "acme.fr"
    assert normalize_domain("  NordPay.NL  ") == "nordpay.nl"
    assert is_valid_domain("example.de") is True
    assert is_valid_domain("not a domain") is False


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["ai_provider"] == "demo"
    assert body["hubspot_mode"] == "simulated"


def test_create_dedup_score_research_sync_lifecycle(client):
    # Create
    res = client.post(
        "/api/companies",
        json={
            "name": "TestCloud GmbH",
            "domain": "https://www.testcloud.de/pricing",
            "country": "Germany",
            "industry": "B2B SaaS",
            "employee_range": "50-200",
            "business_model": "B2B SaaS",
            "description": "Enterprise cloud platform for European teams.",
        },
    )
    assert res.status_code == 201
    company = res.json()
    assert company["domain"] == "testcloud.de"
    cid = company["id"]

    # Duplicate domain rejected
    dup = client.post(
        "/api/companies",
        json={"name": "TestCloud Duplicate", "domain": "testcloud.de"},
    )
    assert dup.status_code == 409

    # Score
    score_res = client.post(f"/api/companies/{cid}/score")
    assert score_res.status_code == 200
    score = score_res.json()
    assert 0 <= score["total_score"] <= 100
    assert score["classification"] in ("High fit", "Medium fit", "Low fit")
    assert "company_size" in score["score_breakdown"]

    # Research (demo mode validates strict Pydantic schema)
    research_res = client.post(f"/api/companies/{cid}/research")
    assert research_res.status_code == 200
    research = research_res.json()
    assert research["confidence"] in ("high", "medium", "low")
    assert len(research["evidence"]) >= 1
    assert len(research["missing_information"]) >= 1

    # CRM Sync (simulated mode with deterministic external ID)
    sync_res = client.post(f"/api/companies/{cid}/sync")
    assert sync_res.status_code == 200
    assert sync_res.json()["sync_status"] == "synced"
    ext_id = sync_res.json()["external_record_id"]

    # Repeated sync is idempotent and keeps same ID
    sync_res_2 = client.post(f"/api/companies/{cid}/sync")
    assert sync_res_2.status_code == 200
    assert sync_res_2.json()["external_record_id"] == ext_id


def test_csv_import_deduplication(client):
    csv_data = (
        "name,domain,country,industry,employee_range\n"
        "Alpha Fintech,alphafintech.fr,France,Fintech,51-200\n"
        "Alpha Duplicate,https://www.alphafintech.fr,France,Fintech,51-200\n"
        "Bad Row,not-a-domain,Germany,SaaS,10-50\n"
    )
    files = {"file": ("companies.csv", io.BytesIO(csv_data.encode("utf-8")), "text/csv")}
    res = client.post("/api/companies/import", files=files)
    assert res.status_code == 200
    body = res.json()
    assert body["created"] == 1
    assert body["skipped_duplicates"] == 1
    assert body["invalid_rows"] == 1


def test_scoring_weights_must_sum_to_100(client):
    bad = client.put(
        "/api/settings/scoring",
        json={
            "company_size": 10,
            "industry_relevance": 10,
            "geography": 10,
            "compliance_signals": 10,
            "tech_business_model": 10,
            "growth_signals": 10,
        },
    )
    assert bad.status_code == 422

    good = client.put(
        "/api/settings/scoring",
        json={
            "company_size": 25,
            "industry_relevance": 25,
            "geography": 15,
            "compliance_signals": 15,
            "tech_business_model": 10,
            "growth_signals": 10,
        },
    )
    assert good.status_code == 200
    assert good.json()["weights"]["company_size"] == 25
