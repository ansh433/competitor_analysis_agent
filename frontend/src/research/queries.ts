import { type QueryClient, useQuery } from "@tanstack/react-query";

import { apiRequest } from "../api/client";
import type {
  CompanySummary,
  OnboardingState,
  ResearchRunStatus,
  ResearchRunSummary,
  WorkspaceSummary,
} from "./types";

const ACTIVE_STATUSES: ResearchRunStatus[] = ["pending", "running"];
const POLL_WHILE_ACTIVE_MS = 5_000;

export function useWorkspaces() {
  return useQuery({
    queryKey: ["workspaces"],
    queryFn: () =>
      apiRequest<{ workspaces: WorkspaceSummary[]; total: number }>(
        "/workspaces",
      ),
  });
}

export function useOnboarding() {
  return useQuery({
    queryKey: ["onboarding"],
    queryFn: () => apiRequest<OnboardingState>("/users/me/onboarding"),
  });
}

export interface ResearchRunFilters {
  status?: ResearchRunStatus[];
  workspaceId?: string;
  companyId?: string;
  limit?: number;
  offset?: number;
}

/** List runs; refetches every few seconds while any listed run is still going. */
export function useResearchRuns(filters: ResearchRunFilters = {}) {
  const params = new URLSearchParams();
  for (const status of filters.status ?? []) params.append("status", status);
  if (filters.workspaceId) params.set("workspace_id", filters.workspaceId);
  if (filters.companyId) params.set("company_id", filters.companyId);
  params.set("limit", String(filters.limit ?? 20));
  if (filters.offset) params.set("offset", String(filters.offset));
  return useQuery({
    queryKey: ["research-runs", params.toString()],
    queryFn: () =>
      apiRequest<{ research_runs: ResearchRunSummary[]; total: number }>(
        `/research-runs?${params.toString()}`,
      ),
    refetchInterval: (query) =>
      query.state.data?.research_runs.some((run) =>
        ACTIVE_STATUSES.includes(run.status),
      )
        ? POLL_WHILE_ACTIVE_MS
        : false,
  });
}

/** Search the user's companies across workspaces by name or domain. */
export function useCompanySearch(query: string) {
  const term = query.trim();
  return useQuery({
    queryKey: ["company-search", term.toLowerCase()],
    queryFn: () =>
      apiRequest<{ companies: CompanySummary[] }>(
        `/companies?query=${encodeURIComponent(term)}&limit=5`,
      ),
    enabled: term.length >= 3,
    staleTime: 30_000,
  });
}

export function isRunActive(status: ResearchRunStatus | undefined): boolean {
  return status !== undefined && ACTIVE_STATUSES.includes(status);
}

/** Refresh every summary a finished or changed run can affect. */
export function invalidateResearchSummaries(queryClient: QueryClient): void {
  for (const key of [
    "research-runs",
    "onboarding",
    "workspaces",
    "workspace",
    "companies",
    "company",
    "company-latest-run",
    "tracked-companies",
    "quota-status",
  ]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}
