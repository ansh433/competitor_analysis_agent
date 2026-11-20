from uuid import UUID

from sqlmodel import Session, func, select

from app.conversations.models import Conversation
from app.conversations.service import get_owned_conversation
from app.core.config import Settings
from app.core.errors import ResourceConflictError, ResourceNotFoundError
from app.quotas.models import ModelTier
from app.quotas.service import lock_and_consume_quota
from app.research.company_identity import (
    display_name_from_domain,
    normalize_company_input,
)
from app.research.models import (
    Company,
    CompanyComparison,
    CompanyResearchStatus,
    Evidence,
    ResearchRun,
    ResearchRunStatus,
    ResearchWorkspace,
)
from app.research.run_schemas import CreateResearchRunRequest
from app.research.service import get_owned_company, get_owned_workspace
from app.users.models import User


def create_research_run(
    session: Session,
    user: User,
    request: CreateResearchRunRequest,
    settings: Settings,
) -> ResearchRun:
    if request.company_id:
        company = get_owned_company(session, user.id, request.company_id)
        workspace = get_owned_workspace(session, user.id, company.workspace_id)
    elif request.workspace_id:
        workspace = get_owned_workspace(session, user.id, request.workspace_id)
        company = None
    else:
        workspace = get_or_create_default_workspace(session, user.id)
        company = None
    conversation = (
        get_owned_conversation(session, user.id, request.conversation_id)
        if request.conversation_id
        else Conversation(user_id=user.id, title=f"{request.company_name_or_url[:180]} research")
    )
    if not request.conversation_id:
        session.add(conversation)
        session.flush()

    if company is None:
        company = _find_or_create_company(session, workspace, request.company_name_or_url)
    lock_and_consume_quota(session, user, request.model_tier, settings)
    model_name = (
        settings.upgraded_gemini_model
        if request.model_tier == ModelTier.UPGRADED
        else settings.gemini_model
    )
    if settings.provider_mode == "deterministic":
        model_name = "deterministic-research-model"
    research_run = ResearchRun(
        user_id=user.id,
        workspace_id=workspace.id,
        company_id=company.id,
        conversation_id=conversation.id,
        objective=request.objective,
        model_used=model_name,
    )
    session.add(research_run)
    session.commit()
    session.refresh(research_run)
    return research_run


def get_owned_research_run(session: Session, user_id: UUID, run_id: UUID) -> ResearchRun:
    research_run = session.exec(
        select(ResearchRun).where(ResearchRun.id == run_id, ResearchRun.user_id == user_id)
    ).first()
    if not research_run:
        raise ResourceNotFoundError("Research run not found")
    return research_run


def require_research_run_startable(research_run: ResearchRun) -> None:
    if research_run.status != ResearchRunStatus.PENDING:
        raise ResourceConflictError("Research run has already been started")


def require_research_run_resumable(research_run: ResearchRun) -> None:
    if research_run.status != ResearchRunStatus.PAUSED:
        raise ResourceConflictError("Research run is not paused")
    if not research_run.checkpoint_state or not research_run.resume_stage:
        raise ResourceConflictError("Research run does not have a resumable checkpoint")


def get_latest_company_research_run(
    session: Session,
    user_id: UUID,
    company_id: UUID,
    status: ResearchRunStatus | None = None,
) -> ResearchRun:
    query = select(ResearchRun).where(
        ResearchRun.user_id == user_id, ResearchRun.company_id == company_id
    )
    if status is not None:
        query = query.where(ResearchRun.status == status)
    research_run = session.exec(query.order_by(ResearchRun.created_at.desc())).first()
    if not research_run:
        raise ResourceNotFoundError("Research run not found")
    return research_run


def list_run_evidence(session: Session, run_id: UUID) -> list[Evidence]:
    return list(
        session.exec(
            select(Evidence)
            .where(Evidence.research_run_id == run_id)
            .order_by(Evidence.created_at, Evidence.id)
        )
    )


def get_run_comparison(session: Session, run_id: UUID) -> CompanyComparison | None:
    return session.exec(
        select(CompanyComparison).where(CompanyComparison.research_run_id == run_id)
    ).first()


def get_owned_evidence(session: Session, user_id: UUID, evidence_id: UUID) -> Evidence:
    evidence = session.exec(
        select(Evidence)
        .join(ResearchRun, Evidence.research_run_id == ResearchRun.id)
        .where(Evidence.id == evidence_id, ResearchRun.user_id == user_id)
    ).first()
    if not evidence:
        raise ResourceNotFoundError("Evidence not found")
    return evidence


def get_owned_comparison(session: Session, user_id: UUID, comparison_id: UUID) -> CompanyComparison:
    comparison = session.exec(
        select(CompanyComparison)
        .join(ResearchWorkspace, CompanyComparison.workspace_id == ResearchWorkspace.id)
        .where(
            CompanyComparison.id == comparison_id,
            ResearchWorkspace.user_id == user_id,
        )
    ).first()
    if not comparison:
        raise ResourceNotFoundError("Comparison not found")
    return comparison


DEFAULT_WORKSPACE_NAME = "My research"


def get_or_create_default_workspace(session: Session, user_id: UUID) -> ResearchWorkspace:
    """Return the user's most recent workspace, creating "My research" if none exist."""
    workspace = session.exec(
        select(ResearchWorkspace)
        .where(ResearchWorkspace.user_id == user_id)
        .order_by(ResearchWorkspace.updated_at.desc())
    ).first()
    if workspace:
        return workspace
    workspace = ResearchWorkspace(
        user_id=user_id,
        name=DEFAULT_WORKSPACE_NAME,
        description="Created automatically for your first research.",
    )
    session.add(workspace)
    session.flush()
    return workspace


def restore_company_status_after_interruption(session: Session, company_id: UUID) -> None:
    """Undo ``IN_PROGRESS`` once a run pauses or fails."""
    company = session.get(Company, company_id)
    if not company or company.research_status != CompanyResearchStatus.IN_PROGRESS:
        return
    completed_runs = session.exec(
        select(func.count())
        .select_from(ResearchRun)
        .where(
            ResearchRun.company_id == company_id,
            ResearchRun.status == ResearchRunStatus.COMPLETED,
        )
    ).one()
    company.research_status = (
        CompanyResearchStatus.RESEARCHED if completed_runs else CompanyResearchStatus.UNRESEARCHED
    )
    session.add(company)


def _find_or_create_company(
    session: Session,
    workspace: ResearchWorkspace,
    company_name_or_url: str,
) -> Company:
    """Match by domain first (``linear.app`` == ``https://www.linear.app``), then by name."""
    reference = normalize_company_input(company_name_or_url)
    company = None
    if reference.domain:
        company = session.exec(
            select(Company).where(
                Company.workspace_id == workspace.id,
                Company.domain.in_([reference.domain, f"www.{reference.domain}"]),  # type: ignore[union-attr]
            )
        ).first()
    if company is None:
        company = session.exec(
            select(Company).where(
                Company.workspace_id == workspace.id,
                func.lower(Company.display_name) == reference.name.lower(),
            )
        ).first()
    if company:
        if reference.domain and not company.domain:
            company.website = reference.website
            company.domain = reference.domain
            session.add(company)
        return company
    company = Company(
        workspace_id=workspace.id,
        display_name=(
            display_name_from_domain(reference.domain) if reference.domain else reference.name
        ),
        website=reference.website,
        domain=reference.domain,
    )
    session.add(company)
    session.flush()
    return company
