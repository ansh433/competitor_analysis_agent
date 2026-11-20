from datetime import datetime
from uuid import UUID

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field

from app.research.models import CompanyResearchStatus, ResearchRunStatus


class CreateWorkspaceRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=10_000)


class UpdateWorkspaceRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=10_000)


class WorkspaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    company_count: int = 0
    run_count: int = 0
    last_activity_at: datetime | None = None


class WorkspaceListResponse(BaseModel):
    workspaces: list[WorkspaceResponse]
    total: int


class CreateCompanyRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=255)
    website: AnyHttpUrl | None = None
    legal_name: str | None = Field(default=None, max_length=255)
    industry: str | None = Field(default=None, max_length=255)
    headquarters: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=25_000)


class UpdateCompanyRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=255)
    website: AnyHttpUrl | None = None
    legal_name: str | None = Field(default=None, max_length=255)
    industry: str | None = Field(default=None, max_length=255)
    headquarters: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=25_000)
    research_status: CompanyResearchStatus | None = None


class CompanyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    legal_name: str | None
    display_name: str
    website: str | None
    domain: str | None
    industry: str | None
    headquarters: str | None
    description: str | None
    research_status: CompanyResearchStatus
    created_at: datetime
    updated_at: datetime
    is_tracked: bool = False
    competitor_of: list["CompanyReference"] = Field(default_factory=list)
    """Companies whose research discovered this one as a competitor."""
    latest_run: "CompanyLatestRun | None" = None


class CompanyReference(BaseModel):
    id: UUID
    display_name: str


class CompanyLatestRun(BaseModel):
    id: UUID
    status: ResearchRunStatus
    objective: str
    created_at: datetime
    completed_at: datetime | None
    run_count: int


class CompanyListResponse(BaseModel):
    companies: list[CompanyResponse]
    total: int


class TrackCompanyRequest(BaseModel):
    monitoring_preferences: dict[str, object] | None = None


class TrackedCompanyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    company_id: UUID
    monitoring_preferences: dict[str, object] | None
    created_at: datetime


class TrackedCompanyListResponse(BaseModel):
    tracked_companies: list[TrackedCompanyResponse]


class TrackingStatusResponse(BaseModel):
    is_tracked: bool
    tracked_company: TrackedCompanyResponse | None


class OnboardingResponse(BaseModel):
    has_workspace: bool
    has_company: bool
    has_started_run: bool
    has_completed_run: bool
    has_tracked_company: bool
    first_completed_company_id: UUID | None
    is_complete: bool


CompanyResponse.model_rebuild()
