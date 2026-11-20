from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.api.deps import CurrentUser, SessionDependency, SettingsDependency
from app.core.threadpool import ApplicationRoute
from app.research.insights import list_research_runs
from app.research.models import ResearchRunStatus
from app.research.run_schemas import (
    ComparisonResponse,
    CreateResearchRunRequest,
    EvidenceResponse,
    ResearchRunDetailResponse,
    ResearchRunListResponse,
    ResearchRunResponse,
)
from app.research.run_service import (
    create_research_run,
    get_latest_company_research_run,
    get_owned_comparison,
    get_owned_evidence,
    get_owned_research_run,
    get_run_comparison,
    list_run_evidence,
    require_research_run_resumable,
    require_research_run_startable,
)
from app.research.stream_runner import stream_research_run

router = APIRouter(tags=["research runs"], route_class=ApplicationRoute)

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


@router.post("/research-runs", response_model=ResearchRunResponse, status_code=201)
def create_research_run_route(
    request: CreateResearchRunRequest,
    current_user: CurrentUser,
    session: SessionDependency,
    settings: SettingsDependency,
) -> ResearchRunResponse:
    return ResearchRunResponse.model_validate(
        create_research_run(session, current_user, request, settings)
    )


@router.get("/research-runs", response_model=ResearchRunListResponse, status_code=200)
def list_research_runs_route(
    current_user: CurrentUser,
    session: SessionDependency,
    status: Annotated[list[ResearchRunStatus] | None, Query()] = None,
    workspace_id: UUID | None = None,
    company_id: UUID | None = None,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
) -> ResearchRunListResponse:
    runs, total = list_research_runs(
        session,
        current_user.id,
        statuses=status,
        workspace_id=workspace_id,
        company_id=company_id,
        offset=offset,
        limit=limit,
    )
    return ResearchRunListResponse(research_runs=runs, total=total)


@router.get("/research-runs/{run_id}", response_model=ResearchRunDetailResponse, status_code=200)
def get_research_run_route(
    run_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
) -> ResearchRunDetailResponse:
    research_run = get_owned_research_run(session, current_user.id, run_id)
    comparison = get_run_comparison(session, run_id)
    return ResearchRunDetailResponse(
        **ResearchRunResponse.model_validate(research_run).model_dump(),
        evidence=[
            EvidenceResponse.model_validate(item) for item in list_run_evidence(session, run_id)
        ],
        comparison_id=comparison.id if comparison else None,
    )


@router.get(
    "/companies/{company_id}/research-runs/latest",
    response_model=ResearchRunDetailResponse,
    status_code=200,
)
def get_latest_company_research_run_route(
    company_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
    status: ResearchRunStatus | None = None,
) -> ResearchRunDetailResponse:
    research_run = get_latest_company_research_run(
        session, current_user.id, company_id, status=status
    )
    comparison = get_run_comparison(session, research_run.id)
    return ResearchRunDetailResponse(
        **ResearchRunResponse.model_validate(research_run).model_dump(),
        evidence=[
            EvidenceResponse.model_validate(item)
            for item in list_run_evidence(session, research_run.id)
        ],
        comparison_id=comparison.id if comparison else None,
    )


@router.post("/research-runs/{run_id}/stream", response_model=None, status_code=200)
def stream_research_run_route(
    run_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
    settings: SettingsDependency,
) -> StreamingResponse:
    research_run = get_owned_research_run(session, current_user.id, run_id)
    require_research_run_startable(research_run)
    return StreamingResponse(
        stream_research_run(
            research_run.id,
            current_user.id,
            research_run.conversation_id,
            settings,
        ),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.post("/research-runs/{run_id}/resume", response_model=None, status_code=200)
def resume_research_run_route(
    run_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
    settings: SettingsDependency,
) -> StreamingResponse:
    research_run = get_owned_research_run(session, current_user.id, run_id)
    require_research_run_resumable(research_run)
    return StreamingResponse(
        stream_research_run(
            research_run.id,
            current_user.id,
            research_run.conversation_id,
            settings,
            resume=True,
        ),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.get("/evidence/{evidence_id}", response_model=EvidenceResponse, status_code=200)
def get_evidence_route(
    evidence_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
) -> EvidenceResponse:
    return EvidenceResponse.model_validate(
        get_owned_evidence(session, current_user.id, evidence_id)
    )


@router.get("/comparisons/{comparison_id}", response_model=ComparisonResponse, status_code=200)
def get_comparison_route(
    comparison_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
) -> ComparisonResponse:
    return ComparisonResponse.model_validate(
        get_owned_comparison(session, current_user.id, comparison_id)
    )
