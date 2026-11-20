"""Read-side summaries for workspaces, companies, runs and onboarding state.

Everything here is derived from existing rows; nothing is stored.
"""

from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlmodel import Session, func, or_, select

from app.research.models import (
    Company,
    CompanyComparison,
    CompetitorRelationship,
    ResearchRun,
    ResearchRunStatus,
    ResearchWorkspace,
    TrackedCompany,
)
from app.research.run_schemas import ResearchRunSummaryResponse
from app.research.schemas import (
    CompanyLatestRun,
    CompanyReference,
    CompanyResponse,
    OnboardingResponse,
    WorkspaceResponse,
)


def describe_workspaces(
    session: Session, workspaces: Sequence[ResearchWorkspace]
) -> list[WorkspaceResponse]:
    ids = [workspace.id for workspace in workspaces]
    if not ids:
        return []
    company_counts = dict(
        session.exec(
            select(Company.workspace_id, func.count())
            .where(Company.workspace_id.in_(ids))  # type: ignore[attr-defined]
            .group_by(Company.workspace_id)
        ).all()
    )
    run_stats = {
        row[0]: (row[1], row[2])
        for row in session.exec(
            select(ResearchRun.workspace_id, func.count(), func.max(ResearchRun.created_at))
            .where(ResearchRun.workspace_id.in_(ids))  # type: ignore[attr-defined]
            .group_by(ResearchRun.workspace_id)
        ).all()
    }
    responses: list[WorkspaceResponse] = []
    for workspace in workspaces:
        run_count, last_run_at = run_stats.get(workspace.id, (0, None))
        responses.append(
            WorkspaceResponse.model_validate(workspace).model_copy(
                update={
                    "company_count": company_counts.get(workspace.id, 0),
                    "run_count": run_count,
                    "last_activity_at": _latest(workspace.updated_at, last_run_at),
                }
            )
        )
    return responses


def describe_companies(
    session: Session, user_id: UUID, companies: Sequence[Company]
) -> list[CompanyResponse]:
    ids = [company.id for company in companies]
    if not ids:
        return []
    tracked = set(
        session.exec(
            select(TrackedCompany.company_id).where(
                TrackedCompany.user_id == user_id,
                TrackedCompany.company_id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    )
    competitor_of: dict[UUID, list[CompanyReference]] = {}
    for competitor_id, source_id, source_name in session.exec(
        select(
            CompetitorRelationship.competitor_company_id,
            Company.id,
            Company.display_name,
        )
        .join(Company, CompetitorRelationship.source_company_id == Company.id)
        .where(CompetitorRelationship.competitor_company_id.in_(ids))  # type: ignore[attr-defined]
    ).all():
        competitor_of.setdefault(competitor_id, []).append(
            CompanyReference(id=source_id, display_name=source_name)
        )
    latest: dict[UUID, ResearchRun] = {}
    run_counts: dict[UUID, int] = {}
    for run in session.exec(
        select(ResearchRun)
        .where(
            ResearchRun.user_id == user_id,
            ResearchRun.company_id.in_(ids),  # type: ignore[attr-defined]
        )
        .order_by(ResearchRun.created_at.desc())
    ).all():
        latest.setdefault(run.company_id, run)
        run_counts[run.company_id] = run_counts.get(run.company_id, 0) + 1
    responses: list[CompanyResponse] = []
    for company in companies:
        run = latest.get(company.id)
        responses.append(
            CompanyResponse.model_validate(company).model_copy(
                update={
                    "is_tracked": company.id in tracked,
                    "competitor_of": competitor_of.get(company.id, []),
                    "latest_run": (
                        CompanyLatestRun(
                            id=run.id,
                            status=run.status,
                            objective=run.objective,
                            created_at=run.created_at,
                            completed_at=run.completed_at,
                            run_count=run_counts[company.id],
                        )
                        if run
                        else None
                    ),
                }
            )
        )
    return responses


def describe_company(session: Session, user_id: UUID, company: Company) -> CompanyResponse:
    return describe_companies(session, user_id, [company])[0]


def list_research_runs(
    session: Session,
    user_id: UUID,
    *,
    statuses: Sequence[ResearchRunStatus] | None,
    workspace_id: UUID | None,
    company_id: UUID | None,
    offset: int,
    limit: int,
) -> tuple[list[ResearchRunSummaryResponse], int]:
    conditions = [ResearchRun.user_id == user_id]
    if statuses:
        conditions.append(ResearchRun.status.in_(statuses))  # type: ignore[attr-defined]
    if workspace_id:
        conditions.append(ResearchRun.workspace_id == workspace_id)
    if company_id:
        conditions.append(ResearchRun.company_id == company_id)
    rows = session.exec(
        select(ResearchRun, Company, ResearchWorkspace)
        .join(Company, ResearchRun.company_id == Company.id)
        .join(ResearchWorkspace, ResearchRun.workspace_id == ResearchWorkspace.id)
        .where(*conditions)
        .order_by(ResearchRun.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    total = session.exec(select(func.count()).select_from(ResearchRun).where(*conditions)).one()
    run_ids = [run.id for run, _, _ in rows]
    comparisons = (
        dict(
            session.exec(
                select(CompanyComparison.research_run_id, CompanyComparison.id).where(
                    CompanyComparison.research_run_id.in_(run_ids)  # type: ignore[union-attr]
                )
            ).all()
        )
        if run_ids
        else {}
    )
    return [
        ResearchRunSummaryResponse(
            id=run.id,
            workspace_id=workspace.id,
            workspace_name=workspace.name,
            company_id=company.id,
            company_name=company.display_name,
            company_domain=company.domain,
            objective=run.objective,
            status=run.status,
            confidence_score=run.confidence_score,
            coverage_score=run.coverage_score,
            resume_stage=run.resume_stage,
            created_at=run.created_at,
            completed_at=run.completed_at,
            comparison_id=comparisons.get(run.id),
        )
        for run, company, workspace in rows
    ], total


def search_companies(
    session: Session, user_id: UUID, query: str, limit: int
) -> list[CompanyResponse]:
    """Find the user's companies by name or domain, across workspaces."""
    term = query.strip().lower()
    if not term:
        return []
    domain_term = term.split("://", 1)[-1].split("/", 1)[0].removeprefix("www.")
    companies = session.exec(
        select(Company)
        .join(ResearchWorkspace, Company.workspace_id == ResearchWorkspace.id)
        .where(
            ResearchWorkspace.user_id == user_id,
            or_(
                func.lower(Company.display_name).contains(term),
                func.lower(Company.domain).contains(domain_term),
            ),
        )
        .order_by(Company.updated_at.desc())
        .limit(limit)
    ).all()
    return describe_companies(session, user_id, companies)


def onboarding_state(session: Session, user_id: UUID) -> OnboardingResponse:
    def exists(statement: object) -> bool:
        return session.exec(statement).first() is not None  # type: ignore[call-overload]

    first_completed = session.exec(
        select(ResearchRun.company_id)
        .where(
            ResearchRun.user_id == user_id,
            ResearchRun.status == ResearchRunStatus.COMPLETED,
        )
        .order_by(ResearchRun.completed_at)
    ).first()
    has_completed = first_completed is not None
    return OnboardingResponse(
        has_workspace=exists(
            select(ResearchWorkspace.id).where(ResearchWorkspace.user_id == user_id)
        ),
        has_company=exists(
            select(Company.id)
            .join(ResearchWorkspace, Company.workspace_id == ResearchWorkspace.id)
            .where(ResearchWorkspace.user_id == user_id)
        ),
        has_started_run=exists(select(ResearchRun.id).where(ResearchRun.user_id == user_id)),
        has_completed_run=has_completed,
        has_tracked_company=exists(
            select(TrackedCompany.id).where(TrackedCompany.user_id == user_id)
        ),
        first_completed_company_id=first_completed,
        is_complete=has_completed,
    )


def _latest(*values: datetime | None) -> datetime | None:
    present = [value for value in values if value is not None]
    if not present:
        return None
    # SQLite returns naive datetimes; compare on the naive wall-clock value.
    return max(present, key=lambda value: value.replace(tzinfo=None))
