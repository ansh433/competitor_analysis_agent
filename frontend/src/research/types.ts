export interface WorkspaceSummary {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  company_count?: number;
  run_count?: number;
  last_activity_at?: string | null;
}

export type ResearchRunStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed";

export interface CompanyReference {
  id: string;
  display_name: string;
}

export interface CompanyLatestRun {
  id: string;
  status: ResearchRunStatus;
  objective: string;
  created_at: string;
  completed_at: string | null;
  run_count: number;
}

export interface CompanySummary {
  id: string;
  workspace_id: string;
  legal_name: string | null;
  display_name: string;
  website: string | null;
  domain: string | null;
  industry: string | null;
  headquarters: string | null;
  description: string | null;
  research_status:
    | "unresearched"
    | "in_progress"
    | "researched"
    | "needs_refresh";
  created_at: string;
  updated_at: string;
  is_tracked?: boolean;
  /** Companies whose research discovered this one as a competitor. */
  competitor_of?: CompanyReference[];
  latest_run?: CompanyLatestRun | null;
}

export interface TrackedCompanySummary {
  id: string;
  workspace_id: string;
  company_id: string;
  monitoring_preferences: Record<string, unknown> | null;
  created_at: string;
}

export interface ResearchRunSummary {
  id: string;
  workspace_id: string;
  workspace_name: string;
  company_id: string;
  company_name: string;
  company_domain: string | null;
  objective: string;
  status: ResearchRunStatus;
  confidence_score: number | null;
  coverage_score: number | null;
  resume_stage: string | null;
  created_at: string;
  completed_at: string | null;
  comparison_id: string | null;
}

export interface OnboardingState {
  has_workspace: boolean;
  has_company: boolean;
  has_started_run: boolean;
  has_completed_run: boolean;
  has_tracked_company: boolean;
  first_completed_company_id: string | null;
  is_complete: boolean;
}
