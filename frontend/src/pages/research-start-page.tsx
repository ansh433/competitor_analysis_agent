import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";

import { apiRequest } from "../api/client";
import { ResearchProgress } from "../components/research-progress";
import {
  DEFAULT_WORKSPACE_NAME,
  MODEL_TIER_LABELS,
  NEW_WORKSPACE_VALUE,
  ResearchBriefForm,
} from "../components/research/research-brief-form";
import { ResearchCompletePanel } from "../components/research/research-complete-panel";
import {
  type RunBrief,
  RunBriefBar,
} from "../components/research/run-brief-bar";
import { CompanyStatusChip, formatShortDate } from "../components/status-chip";
import { useQuotaStatus } from "../quotas/use-quota";
import type { ResearchRunArtifact } from "../research/artifact-types";
import {
  clearResearchCompanyPrefill,
  getResearchCompanyPrefill,
} from "../research/prefill";
import {
  invalidateResearchSummaries,
  useCompanySearch,
  useWorkspaces,
} from "../research/queries";
import type { RunStatus } from "../research/research-activity-model";
import {
  type ResearchViewState,
  applyPayload,
  initialResearchState,
} from "../research/research-view-state";
import type { CompanySummary, WorkspaceSummary } from "../research/types";
import type { ResearchSearch } from "../router";
import { postResearchStream } from "../streaming/research-stream";

interface StartedRun {
  id: string;
  companyId: string;
  workspaceId: string;
}

export function ResearchStartPage(): React.JSX.Element {
  const search = useSearch({ strict: false }) as ResearchSearch;
  const quota = useQuotaStatus();
  const queryClient = useQueryClient();
  const workspaces = useWorkspaces();
  const lockedCompanyQuery = useQuery({
    queryKey: ["company", search.companyId],
    queryFn: () => apiRequest<CompanySummary>(`/companies/${search.companyId}`),
    enabled: Boolean(search.companyId),
  });
  const [research, setResearch] =
    useState<ResearchViewState>(initialResearchState);
  const [isRunning, setIsRunning] = useState(false);
  const [brief, setBrief] = useState<RunBrief | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [startedRun, setStartedRun] = useState<StartedRun | null>(null);
  const isDisabled = !quota.isLoading && !quota.data?.can_start_research;

  const lockedCompany = lockedCompanyQuery.data
    ? {
        id: lockedCompanyQuery.data.id,
        name: search.company ?? lockedCompanyQuery.data.display_name,
      }
    : null;
  const initialCompany =
    search.company ??
    lockedCompanyQuery.data?.display_name ??
    getResearchCompanyPrefill();
  const [companyQuery, setCompanyQuery] = useState(initialCompany);
  useEffect(() => setCompanyQuery(initialCompany), [initialCompany]);
  const debouncedCompany = useDebouncedValue(companyQuery, 350);
  const companyMatches = useCompanySearch(
    lockedCompany ? "" : debouncedCompany,
  );
  const existingCompany = useMemo(
    () => findSameCompany(companyMatches.data?.companies, debouncedCompany),
    [companyMatches.data, debouncedCompany],
  );

  const workspaceList = workspaces.data?.workspaces ?? [];
  const defaultWorkspaceId =
    search.workspaceId &&
    workspaceList.some((workspace) => workspace.id === search.workspaceId)
      ? search.workspaceId
      : (workspaceList[0]?.id ?? "");

  async function handleStartResearch(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const company = String(data.get("company") ?? "");
    const objective = String(data.get("objective") ?? "");
    const selectedWorkspace = String(data.get("workspaceId") ?? "");
    const newWorkspaceName = String(data.get("newWorkspaceName") ?? "").trim();
    const companyId = String(data.get("companyId") ?? "");
    const modelTier = String(data.get("modelTier") ?? "standard");
    setResearch(initialResearchState);
    setStartedRun(null);
    setIsRunning(true);
    setBrief({
      company,
      objective,
      workspaceId: selectedWorkspace,
      workspaceName: describeWorkspaceChoice(
        selectedWorkspace,
        newWorkspaceName,
        workspaceList,
        companyId ? lockedCompanyQuery.data?.workspace_id : undefined,
      ),
      modelTier,
      modelTierLabel: MODEL_TIER_LABELS[modelTier] ?? modelTier,
    });
    setStartedAt(Date.now());
    setIsFormOpen(false);
    clearResearchCompanyPrefill();
    try {
      let workspaceId = selectedWorkspace;
      if (!companyId && selectedWorkspace === NEW_WORKSPACE_VALUE) {
        const created = await apiRequest<WorkspaceSummary>("/workspaces", {
          method: "POST",
          body: JSON.stringify({ name: newWorkspaceName }),
        });
        workspaceId = created.id;
      }
      const researchRun = await apiRequest<ResearchRunArtifact>(
        "/research-runs",
        {
          method: "POST",
          body: JSON.stringify({
            ...(companyId ? { company_id: companyId } : {}),
            ...(!companyId && workspaceId ? { workspace_id: workspaceId } : {}),
            company_name_or_url: company,
            objective,
            model_tier: modelTier,
          }),
        },
      );
      setStartedRun({
        id: researchRun.id,
        companyId: researchRun.company_id,
        workspaceId: researchRun.workspace_id,
      });
      setBrief((current) =>
        current
          ? {
              ...current,
              workspaceId: researchRun.workspace_id,
              workspaceName:
                workspaceList.find(
                  (item) => item.id === researchRun.workspace_id,
                )?.name ?? current.workspaceName,
            }
          : current,
      );
      invalidateResearchSummaries(queryClient);
      setResearch((current) => ({
        ...current,
        researchRunId: researchRun.id,
        conversationId: researchRun.conversation_id,
      }));
      for await (const event of postResearchStream(
        `/research-runs/${researchRun.id}/stream`,
        {},
      )) {
        setResearch((current) => applyPayload(current, event.payload));
      }
      void queryClient.invalidateQueries({ queryKey: ["quota-status"] });
    } catch (error) {
      setResearch((current) => ({
        ...current,
        error: error instanceof Error ? error.message : "Research failed",
      }));
    } finally {
      setIsRunning(false);
      invalidateResearchSummaries(queryClient);
    }
  }

  async function handleResumeResearch(): Promise<void> {
    if (!research.researchRunId) return;
    setIsRunning(true);
    setResearch((current) => ({
      ...current,
      error: null,
      isPaused: false,
      isFinished: false,
    }));
    try {
      for await (const event of postResearchStream(
        `/research-runs/${research.researchRunId}/resume`,
        {},
      )) {
        setResearch((current) => applyPayload(current, event.payload));
      }
    } catch (error) {
      setResearch((current) => ({
        ...current,
        error: error instanceof Error ? error.message : "Resume failed",
      }));
    } finally {
      setIsRunning(false);
      invalidateResearchSummaries(queryClient);
    }
  }

  const status = deriveRunStatus(research, isRunning);
  const hasRun = brief !== null && (isRunning || research.stages.length > 0);
  const showForm = !hasRun || isFormOpen;
  const isWaitingForCompany =
    Boolean(search.companyId) && lockedCompanyQuery.isPending;

  return (
    <section className="mx-auto max-w-5xl">
      <header>
        <h1 className="page-title">Start research</h1>
        <p
          className={`mt-3 max-w-xl text-sm leading-6 text-ink-secondary ${hasRun ? "hidden sm:block" : ""}`}
        >
          Name a company and the decision you need to make. Compass finds its
          competitors and the evidence behind the comparison.
        </p>
      </header>

      {isDisabled ? (
        <div
          role="alert"
          className="mt-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950 shadow-quiet"
        >
          <AlertTriangle
            className="mt-0.5 shrink-0"
            aria-hidden="true"
            size={20}
          />
          Daily research allowance exhausted. Existing dossiers remain available
          until the quota resets.
        </div>
      ) : null}

      <div className="mt-5 min-w-0 space-y-4 sm:mt-8 sm:space-y-6">
        {hasRun && brief ? (
          <RunBriefBar
            brief={brief}
            status={status}
            isFormOpen={isFormOpen}
            onToggleForm={() => setIsFormOpen((open) => !open)}
            note={
              status === "running"
                ? "Runs in the background. You can leave this page; the report is saved when it finishes."
                : undefined
            }
          />
        ) : null}
        {status === "completed" && startedRun && brief ? (
          <ResearchCompletePanel
            runId={startedRun.id}
            companyId={startedRun.companyId}
            workspaceId={startedRun.workspaceId}
            workspaceName={brief.workspaceName}
          />
        ) : null}
        {showForm && !isWaitingForCompany && !workspaces.isPending ? (
          <ResearchBriefForm
            key={`${brief ? `${brief.company}-${startedAt}` : "initial"}-${initialCompany}-${defaultWorkspaceId}`}
            workspaces={workspaceList}
            defaults={{
              company: brief?.company ?? initialCompany,
              objective: brief?.objective ?? "",
              workspaceId: brief?.workspaceId ?? defaultWorkspaceId,
              modelTier: brief?.modelTier ?? "standard",
            }}
            quotaTiers={quota.data?.tiers}
            lockedCompany={lockedCompany}
            onCompanyChange={setCompanyQuery}
            companyHint={
              existingCompany ? (
                <ExistingCompanyHint
                  company={existingCompany}
                  workspaceName={
                    workspaceList.find(
                      (workspace) =>
                        workspace.id === existingCompany.workspace_id,
                    )?.name
                  }
                />
              ) : lockedCompany ? (
                <p className="text-xs text-ink-muted">
                  Research will update this company's dossier in its workspace.
                </p>
              ) : null
            }
            isDisabled={isDisabled}
            isSubmitDisabled={isDisabled || quota.isLoading || isRunning}
            isRunning={isRunning}
            onSubmit={(event) => void handleStartResearch(event)}
          />
        ) : null}
        {research.error ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-quiet"
          >
            <p>{research.error}</p>
            {research.isPaused ? (
              <button
                type="button"
                onClick={() => void handleResumeResearch()}
                disabled={isRunning}
                className="button-primary mt-4"
              >
                {isRunning ? "Resuming…" : "Resume research"}
              </button>
            ) : null}
          </div>
        ) : null}
        {isRunning || research.stages.length > 0 ? (
          <ResearchProgress
            key={startedAt ?? "run"}
            status={status}
            startedAt={startedAt}
            stages={research.stages}
            tools={research.tools}
            sources={research.sources}
            streamedText={research.streamedText}
            evidence={research.evidence}
            gaps={research.gaps}
            comparison={research.comparison}
            conversationId={research.conversationId}
          />
        ) : null}
      </div>
    </section>
  );
}

function ExistingCompanyHint({
  company,
  workspaceName,
}: {
  company: CompanySummary;
  workspaceName: string | undefined;
}): React.JSX.Element {
  const run = company.latest_run;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-secondary">
      <CompanyStatusChip company={company} />
      <span>
        Already in {workspaceName ?? "a workspace"}
        {run?.completed_at
          ? ` · last researched ${formatShortDate(run.completed_at)}`
          : ""}
        . Research will update it.
      </span>
      {run?.status === "completed" ? (
        <Link
          to="/companies/$companyId"
          params={{ companyId: company.id }}
          className="text-link font-medium"
        >
          Open dossier
        </Link>
      ) : null}
    </p>
  );
}

/** Pick the search hit that is the same company, by domain or exact name. */
function findSameCompany(
  companies: CompanySummary[] | undefined,
  input: string,
): CompanySummary | null {
  const value = input.trim().toLowerCase();
  if (!companies || value.length < 3) return null;
  const domain = value
    .replace(/^[a-z]+:\/\//, "")
    .split("/")[0]
    ?.replace(/^www\./, "");
  return (
    companies.find(
      (company) =>
        company.display_name.toLowerCase() === value ||
        (domain !== undefined && company.domain === domain),
    ) ?? null
  );
}

function describeWorkspaceChoice(
  selected: string,
  newName: string,
  workspaces: WorkspaceSummary[],
  lockedWorkspaceId: string | undefined,
): string {
  const lookupId = lockedWorkspaceId ?? selected;
  if (!lockedWorkspaceId && selected === NEW_WORKSPACE_VALUE) return newName;
  return (
    workspaces.find((workspace) => workspace.id === lookupId)?.name ??
    DEFAULT_WORKSPACE_NAME
  );
}

function useDebouncedValue<Value>(value: Value, delayMs: number): Value {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Map the streamed view state onto the presentation lifecycle. */
export function deriveRunStatus(
  research: ResearchViewState,
  isRunning: boolean,
): RunStatus {
  if (isRunning) return "running";
  if (research.isPaused) return "paused";
  if (research.error) return "failed";
  if (research.isFinished || research.streamedText) return "completed";
  return research.stages.length > 0 ? "failed" : "idle";
}
