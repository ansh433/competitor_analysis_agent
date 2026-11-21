import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Loader2,
  Play,
  RotateCcw,
  Telescope,
} from "lucide-react";
import { useEffect } from "react";

import { apiRequest } from "../api/client";
import { DossierReport } from "../components/dossier-report";
import { EmptyState, RunRow } from "../components/run-list";
import { CompanyStatusChip, formatShortDate } from "../components/status-chip";
import type { ResearchRunArtifact } from "../research/artifact-types";
import { markDossierReviewed } from "../research/onboarding-progress";
import {
  invalidateResearchSummaries,
  isRunActive,
  useResearchRuns,
} from "../research/queries";
import type {
  CompanySummary,
  TrackedCompanySummary,
  WorkspaceSummary,
} from "../research/types";
import { postResearchStream } from "../streaming/research-stream";

export function CompanyDetailPage(): React.JSX.Element {
  const { companyId } = useParams({ strict: false }) as { companyId: string };
  const queryClient = useQueryClient();
  const company = useQuery({
    queryKey: ["company", companyId],
    queryFn: () => apiRequest<CompanySummary>(`/companies/${companyId}`),
    refetchInterval: (query) =>
      query.state.data?.research_status === "in_progress" ? 5_000 : false,
  });
  const workspaceId = company.data?.workspace_id;
  const workspace = useQuery({
    queryKey: ["workspace", workspaceId],
    queryFn: () => {
      if (!workspaceId) throw new Error("Workspace is unavailable");
      return apiRequest<WorkspaceSummary>(`/workspaces/${workspaceId}`);
    },
    enabled: Boolean(workspaceId),
  });
  const latestRunSummary = company.data?.latest_run ?? null;
  // The newest completed run carries the report; a newer run may still be
  // running, paused, or failed without hiding it.
  const report = useQuery({
    queryKey: ["company-latest-report", companyId, latestRunSummary?.id],
    queryFn: () =>
      apiRequest<ResearchRunArtifact>(
        `/companies/${companyId}/research-runs/latest?status=completed`,
      ),
    enabled: Boolean(latestRunSummary),
    retry: false,
  });
  const runs = useResearchRuns({ companyId, limit: 10 });
  const tracking = useMutation({
    mutationFn: async (shouldTrack: boolean): Promise<unknown> =>
      shouldTrack
        ? apiRequest<TrackedCompanySummary>(
            `/companies/${companyId}/tracking`,
            {
              method: "PUT",
              body: JSON.stringify({ monitoring_preferences: { news: true } }),
            },
          )
        : apiRequest<void>(`/companies/${companyId}/tracking`, {
            method: "DELETE",
          }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["company", companyId] });
      void queryClient.invalidateQueries({ queryKey: ["tracked-companies"] });
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
    },
  });
  const resumeRun = useMutation({
    mutationFn: async (runId: string) => {
      for await (const event of postResearchStream(
        `/research-runs/${runId}/resume`,
        {},
      )) {
        if (event.payload.kind === "error") {
          throw new Error(event.payload.message);
        }
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["company", companyId] });
      invalidateResearchSummaries(queryClient);
    },
  });

  const hasReport = Boolean(report.data?.final_report);
  useEffect(() => {
    if (hasReport) markDossierReviewed();
  }, [hasReport]);

  if (company.isPending) {
    return (
      <output className="mx-auto block max-w-6xl text-sm text-ink-secondary">
        Loading company…
      </output>
    );
  }

  if (company.isError) {
    return (
      <p role="alert" className="mx-auto max-w-6xl text-sm text-red-800">
        {company.error.message}
      </p>
    );
  }

  const data = company.data;
  const isTracked = data.is_tracked ?? false;
  const isRunning =
    data.research_status === "in_progress" ||
    (latestRunSummary !== null &&
      isRunActive(latestRunSummary.status) &&
      latestRunSummary.status !== "paused");
  const researchSearch = {
    workspaceId: data.workspace_id,
    companyId: data.id,
    company: data.website ?? data.display_name,
  };
  const competitorOf = data.competitor_of ?? [];
  const previousRuns = (runs.data?.research_runs ?? []).filter(
    (run) => run.id !== report.data?.id,
  );

  return (
    <section className="mx-auto max-w-6xl">
      <Link
        to="/workspaces/$workspaceId"
        params={{ workspaceId: data.workspace_id }}
        className="text-link text-sm"
      >
        {workspace.data?.name ?? "Back to workspace"}
      </Link>

      <div className="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-start">
        <div className="min-w-0">
          {data.industry ? <p className="eyebrow">{data.industry}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="page-title break-words">{data.display_name}</h1>
            <CompanyStatusChip company={data} />
          </div>
          {data.domain ? (
            <p className="telemetry mt-2 text-xs text-ink-muted">
              {data.domain}
            </p>
          ) : null}
          {data.description ? (
            <p className="mt-3 max-w-[68ch] text-ink-secondary">
              {data.description}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 self-start">
          {isRunning ? null : (
            <Link
              to="/research"
              search={researchSearch}
              className={
                latestRunSummary ? "button-secondary" : "button-primary"
              }
            >
              <Telescope aria-hidden="true" size={17} />
              {latestRunSummary ? "Refresh research" : "Research this company"}
            </Link>
          )}
          <button
            type="button"
            onClick={() => tracking.mutate(!isTracked)}
            disabled={tracking.isPending}
            aria-pressed={isTracked}
            className="button-secondary"
          >
            {isTracked ? (
              <BookmarkCheck aria-hidden="true" size={18} />
            ) : (
              <BookmarkPlus aria-hidden="true" size={18} />
            )}
            {tracking.isPending
              ? "Saving…"
              : isTracked
                ? "Tracked"
                : "Track company"}
          </button>
        </div>
      </div>

      {tracking.error ? (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {tracking.error.message}
        </p>
      ) : null}
      {tracking.isSuccess && isTracked ? (
        <p className="mt-3 text-sm text-ink-secondary">
          Saved to{" "}
          <Link to="/tracked-companies" className="text-link">
            Tracked companies
          </Link>
          . Automatic monitoring isn't available yet. Use Refresh research to
          update the report.
        </p>
      ) : null}

      {competitorOf.length > 0 ? (
        <p className="mt-6 text-sm text-ink-secondary">
          Discovered as a competitor of{" "}
          {competitorOf.map((item, index) => (
            <span key={item.id}>
              {index > 0 ? ", " : ""}
              <Link
                to="/companies/$companyId"
                params={{ companyId: item.id }}
                className="text-link"
              >
                {item.display_name}
              </Link>
            </span>
          ))}
          .
        </p>
      ) : null}

      {isRunning && latestRunSummary ? (
        <StateCard tone="info">
          <Loader2
            className="mt-0.5 shrink-0 animate-spin"
            aria-hidden="true"
            size={20}
          />
          <div>
            <h2 className="font-semibold">Research in progress</h2>
            <p className="mt-1 text-sm">
              "{latestRunSummary.objective}". Started{" "}
              {formatShortDate(latestRunSummary.created_at)}. It keeps running
              if you leave; this page updates when it's done.
            </p>
          </div>
        </StateCard>
      ) : null}

      {latestRunSummary?.status === "paused" ? (
        <StateCard
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => resumeRun.mutate(latestRunSummary.id)}
              disabled={resumeRun.isPending}
              className="button-primary shrink-0"
            >
              <Play aria-hidden="true" size={17} />
              {resumeRun.isPending ? "Resuming…" : "Resume research"}
            </button>
          }
        >
          <AlertTriangle
            className="mt-0.5 shrink-0"
            aria-hidden="true"
            size={20}
          />
          <div>
            <h2 className="font-semibold">Research paused</h2>
            <p className="mt-1 text-sm">
              A provider stopped responding. Resume picks up from the last saved
              step; nothing is lost.
            </p>
            {resumeRun.error ? (
              <p role="alert" className="mt-2 text-sm">
                {resumeRun.error.message}
              </p>
            ) : null}
          </div>
        </StateCard>
      ) : null}

      {latestRunSummary?.status === "failed" ? (
        <StateCard
          tone="error"
          action={
            <Link
              to="/research"
              search={researchSearch}
              className="button-primary shrink-0"
            >
              <RotateCcw aria-hidden="true" size={17} /> Try again
            </Link>
          }
        >
          <AlertTriangle
            className="mt-0.5 shrink-0"
            aria-hidden="true"
            size={20}
          />
          <div>
            <h2 className="font-semibold">The latest research failed</h2>
            <p className="mt-1 text-sm">
              "{latestRunSummary.objective}" didn't finish.
              {hasReport ? " The previous report is shown below." : ""}
            </p>
          </div>
        </StateCard>
      ) : null}

      {!latestRunSummary ? (
        <div className="mt-10">
          <EmptyState>
            No research yet for {data.display_name}.{" "}
            <Link to="/research" search={researchSearch} className="text-link">
              Research it
            </Link>{" "}
            to get its competitors, pricing, and positioning, with a source for
            every claim.
          </EmptyState>
        </div>
      ) : null}

      {report.data?.final_report ? (
        <div className="mt-12 border-t border-hairline pt-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <p className="min-w-0 text-sm text-ink-secondary">
              Researched{" "}
              {formatShortDate(
                report.data.completed_at ?? report.data.created_at,
              )}{" "}
              for "{report.data.objective}"
            </p>
            {report.data.comparison_id ? (
              <Link
                to="/comparisons/$comparisonId"
                params={{ comparisonId: report.data.comparison_id }}
                className="text-link text-sm"
              >
                Open comparison
              </Link>
            ) : null}
          </div>
          <DossierReport
            markdown={report.data.final_report}
            evidence={report.data.evidence}
            conversationId={report.data.conversation_id}
            coverageScore={report.data.coverage_score}
            confidenceScore={report.data.confidence_score}
            label={workspace.data?.name ?? data.display_name}
          />
        </div>
      ) : null}

      {previousRuns.length > 0 ? (
        <section aria-labelledby="run-history-title" className="mt-14">
          <h2
            id="run-history-title"
            className="section-title border-b border-hairline pb-3"
          >
            Research history
          </h2>
          <ul className="mt-3 space-y-3">
            {previousRuns.map((run) => (
              <RunRow key={run.id} run={run} showWorkspace={false} />
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

const toneClasses = {
  info: "border-teal/30 bg-teal/5 text-ink",
  warning: "border-amber-300 bg-amber-50 text-amber-950",
  error: "border-red-200 bg-red-50 text-red-950",
} as const;

function StateCard({
  tone,
  action,
  children,
}: {
  tone: keyof typeof toneClasses;
  action?: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div
      className={`mt-8 flex flex-col items-start justify-between gap-5 rounded-xl border p-5 shadow-quiet sm:flex-row ${toneClasses[tone]}`}
    >
      <div className="flex gap-3">{children}</div>
      {action}
    </div>
  );
}
