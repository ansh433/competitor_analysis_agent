from urllib.parse import quote

import pytest

from app.core.errors import ExternalProviderError
from tests.client import IntegrationClient
from tests.integration.test_research_runs import (
    create_user_headers,
    create_workspace,
)

pytestmark = pytest.mark.integration

OBJECTIVE = "Assess product differentiation and pricing for a market-entry decision."


def start_run(
    client: IntegrationClient, headers: dict[str, str], **body: object
) -> dict[str, object]:
    response = client.post(
        "/api/v1/research-runs",
        headers=headers,
        json={"objective": OBJECTIVE, "model_tier": "standard", **body},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_first_run_without_workspace_creates_my_research(client: IntegrationClient) -> None:
    headers = create_user_headers(client, "first-run")
    onboarding = client.get("/api/v1/users/me/onboarding", headers=headers).json()
    assert onboarding == {
        "has_workspace": False,
        "has_company": False,
        "has_started_run": False,
        "has_completed_run": False,
        "has_tracked_company": False,
        "first_completed_company_id": None,
        "is_complete": False,
    }

    run = start_run(client, headers, company_name_or_url="linear.app")
    workspaces = client.get("/api/v1/workspaces", headers=headers).json()["workspaces"]
    assert [workspace["name"] for workspace in workspaces] == ["My research"]
    assert run["workspace_id"] == workspaces[0]["id"]

    # A second run without a workspace reuses the most recent one.
    second = start_run(client, headers, company_name_or_url="Asana")
    assert second["workspace_id"] == workspaces[0]["id"]


def test_bare_domain_matches_company_added_with_full_url(client: IntegrationClient) -> None:
    headers = create_user_headers(client, "domain-match")
    workspace_id = create_workspace(client, headers, "Matching")
    added = client.post(
        f"/api/v1/workspaces/{workspace_id}/companies",
        headers=headers,
        json={"display_name": "Linear", "website": "https://www.linear.app"},
    ).json()
    assert added["domain"] == "linear.app"

    for spelling in ("linear.app", "https://linear.app/pricing", "www.linear.app", "LINEAR"):
        run = start_run(client, headers, workspace_id=workspace_id, company_name_or_url=spelling)
        assert run["company_id"] == added["id"], spelling
    companies = client.get(f"/api/v1/workspaces/{workspace_id}/companies", headers=headers).json()
    assert companies["total"] == 1


def test_company_id_targets_that_company(client: IntegrationClient) -> None:
    headers = create_user_headers(client, "company-id")
    workspace_id = create_workspace(client, headers, "Targeted")
    company = client.post(
        f"/api/v1/workspaces/{workspace_id}/companies",
        headers=headers,
        json={"display_name": "Northstar"},
    ).json()
    run = start_run(client, headers, company_id=company["id"], company_name_or_url="Northstar")
    assert run["company_id"] == company["id"]
    assert run["workspace_id"] == workspace_id


def test_completed_run_updates_summaries_and_marks_competitors_unresearched(
    client: IntegrationClient,
) -> None:
    headers = create_user_headers(client, "summaries")
    workspace_id = create_workspace(client, headers, "Summaries")
    run = start_run(
        client, headers, workspace_id=workspace_id, company_name_or_url="Acme Collaboration"
    )
    stream = client.post(f"/api/v1/research-runs/{run['id']}/stream", headers=headers)
    assert stream.status_code == 200

    companies = client.get(f"/api/v1/workspaces/{workspace_id}/companies", headers=headers).json()[
        "companies"
    ]
    primary = next(item for item in companies if item["id"] == run["company_id"])
    discovered = [item for item in companies if item["id"] != run["company_id"]]
    assert primary["research_status"] == "researched"
    assert primary["latest_run"]["status"] == "completed"
    assert primary["latest_run"]["run_count"] == 1
    assert primary["competitor_of"] == []
    assert discovered, "the deterministic run discovers competitors"
    for competitor in discovered:
        assert competitor["research_status"] == "unresearched"
        assert competitor["latest_run"] is None
        assert competitor["competitor_of"] == [
            {"id": primary["id"], "display_name": primary["display_name"]}
        ]

    workspace = client.get(f"/api/v1/workspaces/{workspace_id}", headers=headers).json()
    assert workspace["company_count"] == len(companies)
    assert workspace["run_count"] == 1
    assert workspace["last_activity_at"]

    runs = client.get(f"/api/v1/research-runs?status={quote('completed')}", headers=headers).json()
    assert runs["total"] == 1
    summary = runs["research_runs"][0]
    assert summary["id"] == run["id"]
    assert summary["workspace_name"] == "Summaries"
    assert summary["company_name"] == primary["display_name"]
    assert summary["comparison_id"]
    assert (
        client.get(f"/api/v1/research-runs?status={quote('running')}", headers=headers).json()[
            "total"
        ]
        == 0
    )

    search = client.get(
        f"/api/v1/companies?query={quote(str(primary['display_name'][:4]))}", headers=headers
    ).json()
    assert primary["id"] in [item["id"] for item in search["companies"]]

    assert (
        client.get(f"/api/v1/companies/{primary['id']}/tracking", headers=headers).json()[
            "is_tracked"
        ]
        is False
    )
    client.put(
        f"/api/v1/companies/{primary['id']}/tracking",
        headers=headers,
        json={"monitoring_preferences": {"news": True}},
    )
    assert client.get(f"/api/v1/companies/{primary['id']}", headers=headers).json()["is_tracked"]
    assert (
        client.get(f"/api/v1/companies/{primary['id']}/tracking", headers=headers).json()[
            "is_tracked"
        ]
        is True
    )

    onboarding = client.get("/api/v1/users/me/onboarding", headers=headers).json()
    assert onboarding["has_completed_run"] is True
    assert onboarding["has_tracked_company"] is True
    assert onboarding["first_completed_company_id"] == primary["id"]
    assert onboarding["is_complete"] is True


def test_failed_run_restores_company_status(
    client: IntegrationClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail_provider_build(*_args: object, **_kwargs: object) -> object:
        raise ExternalProviderError("deterministic provider failure")

    monkeypatch.setattr("app.research.stream_runner.build_research_providers", fail_provider_build)
    headers = create_user_headers(client, "status-restore")
    workspace_id = create_workspace(client, headers, "Restore")
    run = start_run(client, headers, workspace_id=workspace_id, company_name_or_url="Acme")
    client.post(f"/api/v1/research-runs/{run['id']}/stream", headers=headers)
    company = client.get(f"/api/v1/companies/{run['company_id']}", headers=headers).json()
    assert company["research_status"] == "unresearched"
    assert company["latest_run"]["status"] == "failed"


def test_failed_refresh_keeps_previous_report_reachable(
    client: IntegrationClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    headers = create_user_headers(client, "failed-refresh")
    workspace_id = create_workspace(client, headers, "Refresh")
    first = start_run(client, headers, workspace_id=workspace_id, company_name_or_url="Acme")
    client.post(f"/api/v1/research-runs/{first['id']}/stream", headers=headers)
    company_id = first["company_id"]
    client.put(
        f"/api/v1/companies/{company_id}/tracking",
        headers=headers,
        json={"monitoring_preferences": {"news": True}},
    )

    def fail_provider_build(*_args: object, **_kwargs: object) -> object:
        raise ExternalProviderError("deterministic provider failure")

    monkeypatch.setattr("app.research.stream_runner.build_research_providers", fail_provider_build)
    second = start_run(client, headers, company_id=company_id, company_name_or_url="Acme")
    assert second["company_id"] == company_id
    client.post(f"/api/v1/research-runs/{second['id']}/stream", headers=headers)

    company = client.get(f"/api/v1/companies/{company_id}", headers=headers).json()
    assert company["research_status"] == "researched"
    assert company["latest_run"]["id"] == second["id"]
    assert company["latest_run"]["status"] == "failed"
    assert company["latest_run"]["run_count"] == 2

    latest = client.get(f"/api/v1/companies/{company_id}/research-runs/latest", headers=headers)
    assert latest.json()["id"] == second["id"]
    report = client.get(
        f"/api/v1/companies/{company_id}/research-runs/latest?status=completed", headers=headers
    ).json()
    assert report["id"] == first["id"]
    assert report["final_report"]
    assert report["completed_at"]

    assert (
        client.delete(f"/api/v1/companies/{company_id}/tracking", headers=headers).status_code
        == 204
    )
    assert (
        client.get(f"/api/v1/companies/{company_id}", headers=headers).json()["is_tracked"] is False
    )


def test_summaries_are_tenant_isolated(client: IntegrationClient) -> None:
    owner = create_user_headers(client, "summary-owner")
    other = create_user_headers(client, "summary-other")
    workspace_id = create_workspace(client, owner, "Private summaries")
    run = start_run(client, owner, workspace_id=workspace_id, company_name_or_url="Secretco")
    assert client.get("/api/v1/research-runs", headers=other).json()["total"] == 0
    assert (
        client.get(f"/api/v1/companies?query={quote('Secret')}", headers=other).json()["total"] == 0
    )
    assert (
        client.get(f"/api/v1/companies/{run['company_id']}/tracking", headers=other).status_code
        == 404
    )
    response = client.post(
        "/api/v1/research-runs",
        headers=other,
        json={
            "objective": OBJECTIVE,
            "company_id": run["company_id"],
            "company_name_or_url": "Secretco",
        },
    )
    assert response.status_code == 404
