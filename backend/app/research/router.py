from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.api.deps import CurrentUser, SessionDependency
from app.core.threadpool import ApplicationRoute
from app.research.insights import (
    describe_companies,
    describe_company,
    describe_workspaces,
    onboarding_state,
    search_companies,
)
from app.research.schemas import (
    CompanyListResponse,
    CompanyResponse,
    CreateCompanyRequest,
    CreateWorkspaceRequest,
    OnboardingResponse,
    TrackCompanyRequest,
    TrackedCompanyListResponse,
    TrackedCompanyResponse,
    TrackingStatusResponse,
    UpdateCompanyRequest,
    UpdateWorkspaceRequest,
    WorkspaceListResponse,
    WorkspaceResponse,
)
from app.research.service import (
    create_company,
    create_workspace,
    delete_company,
    delete_workspace,
    find_tracked_company,
    get_owned_company,
    get_owned_workspace,
    list_companies,
    list_tracked_companies,
    list_workspaces,
    track_company,
    untrack_company,
    update_company,
    update_workspace,
)

router = APIRouter(tags=["research workspaces"], route_class=ApplicationRoute)


@router.post("/workspaces", response_model=WorkspaceResponse, status_code=201)
def create_workspace_route(
    request: CreateWorkspaceRequest, current_user: CurrentUser, session: SessionDependency
) -> WorkspaceResponse:
    return describe_workspaces(session, [create_workspace(session, current_user.id, request)])[0]


@router.get("/workspaces", response_model=WorkspaceListResponse, status_code=200)
def list_workspaces_route(
    current_user: CurrentUser,
    session: SessionDependency,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
) -> WorkspaceListResponse:
    workspaces, total = list_workspaces(session, current_user.id, offset, limit)
    return WorkspaceListResponse(workspaces=describe_workspaces(session, workspaces), total=total)


@router.get("/workspaces/{workspace_id}", response_model=WorkspaceResponse, status_code=200)
def get_workspace_route(
    workspace_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> WorkspaceResponse:
    return describe_workspaces(
        session, [get_owned_workspace(session, current_user.id, workspace_id)]
    )[0]


@router.patch("/workspaces/{workspace_id}", response_model=WorkspaceResponse, status_code=200)
def update_workspace_route(
    workspace_id: UUID,
    request: UpdateWorkspaceRequest,
    current_user: CurrentUser,
    session: SessionDependency,
) -> WorkspaceResponse:
    workspace = get_owned_workspace(session, current_user.id, workspace_id)
    return describe_workspaces(session, [update_workspace(session, workspace, request)])[0]


@router.delete("/workspaces/{workspace_id}", response_model=None, status_code=204)
def delete_workspace_route(
    workspace_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> Response:
    delete_workspace(session, get_owned_workspace(session, current_user.id, workspace_id))
    return Response(status_code=204)


@router.post(
    "/workspaces/{workspace_id}/companies", response_model=CompanyResponse, status_code=201
)
def create_company_route(
    workspace_id: UUID,
    request: CreateCompanyRequest,
    current_user: CurrentUser,
    session: SessionDependency,
) -> CompanyResponse:
    workspace = get_owned_workspace(session, current_user.id, workspace_id)
    return describe_company(session, current_user.id, create_company(session, workspace, request))


@router.get(
    "/workspaces/{workspace_id}/companies", response_model=CompanyListResponse, status_code=200
)
def list_companies_route(
    workspace_id: UUID,
    current_user: CurrentUser,
    session: SessionDependency,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> CompanyListResponse:
    workspace = get_owned_workspace(session, current_user.id, workspace_id)
    companies, total = list_companies(session, workspace, offset, limit)
    return CompanyListResponse(
        companies=describe_companies(session, current_user.id, companies), total=total
    )


@router.get("/companies", response_model=CompanyListResponse, status_code=200)
def search_companies_route(
    current_user: CurrentUser,
    session: SessionDependency,
    query: str = Query(min_length=1, max_length=255),
    limit: int = Query(default=5, ge=1, le=50),
) -> CompanyListResponse:
    companies = search_companies(session, current_user.id, query, limit)
    return CompanyListResponse(companies=companies, total=len(companies))


@router.get("/companies/{company_id}", response_model=CompanyResponse, status_code=200)
def get_company_route(
    company_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> CompanyResponse:
    return describe_company(
        session, current_user.id, get_owned_company(session, current_user.id, company_id)
    )


@router.patch("/companies/{company_id}", response_model=CompanyResponse, status_code=200)
def update_company_route(
    company_id: UUID,
    request: UpdateCompanyRequest,
    current_user: CurrentUser,
    session: SessionDependency,
) -> CompanyResponse:
    company = get_owned_company(session, current_user.id, company_id)
    return describe_company(session, current_user.id, update_company(session, company, request))


@router.delete("/companies/{company_id}", response_model=None, status_code=204)
def delete_company_route(
    company_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> Response:
    delete_company(session, get_owned_company(session, current_user.id, company_id))
    return Response(status_code=204)


@router.put(
    "/companies/{company_id}/tracking", response_model=TrackedCompanyResponse, status_code=200
)
def track_company_route(
    company_id: UUID,
    request: TrackCompanyRequest,
    current_user: CurrentUser,
    session: SessionDependency,
) -> TrackedCompanyResponse:
    company = get_owned_company(session, current_user.id, company_id)
    return TrackedCompanyResponse.model_validate(
        track_company(session, current_user.id, company, request)
    )


@router.get(
    "/companies/{company_id}/tracking", response_model=TrackingStatusResponse, status_code=200
)
def get_tracking_route(
    company_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> TrackingStatusResponse:
    company = get_owned_company(session, current_user.id, company_id)
    tracked = find_tracked_company(session, current_user.id, company)
    return TrackingStatusResponse(
        is_tracked=tracked is not None,
        tracked_company=TrackedCompanyResponse.model_validate(tracked) if tracked else None,
    )


@router.delete("/companies/{company_id}/tracking", response_model=None, status_code=204)
def untrack_company_route(
    company_id: UUID, current_user: CurrentUser, session: SessionDependency
) -> Response:
    untrack_company(
        session, current_user.id, get_owned_company(session, current_user.id, company_id)
    )
    return Response(status_code=204)


@router.get("/tracked-companies", response_model=TrackedCompanyListResponse, status_code=200)
def list_tracked_companies_route(
    current_user: CurrentUser, session: SessionDependency
) -> TrackedCompanyListResponse:
    return TrackedCompanyListResponse(
        tracked_companies=[
            TrackedCompanyResponse.model_validate(item)
            for item in list_tracked_companies(session, current_user.id)
        ]
    )


@router.get("/users/me/onboarding", response_model=OnboardingResponse, status_code=200)
def get_onboarding_route(
    current_user: CurrentUser, session: SessionDependency
) -> OnboardingResponse:
    return onboarding_state(session, current_user.id)
