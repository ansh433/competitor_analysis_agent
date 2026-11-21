import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  FolderOpen,
  Table2,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import type { ResearchRunArtifact } from "../../research/artifact-types";
import { invalidateResearchSummaries } from "../../research/queries";
import type { CompanySummary } from "../../research/types";

interface ResearchCompletePanelProps {
  runId: string;
  companyId: string;
  workspaceId: string;
  workspaceName: string;
}

/** Next steps once a run's report is saved. */
export function ResearchCompletePanel({
  runId,
  companyId,
  workspaceId,
  workspaceName,
}: ResearchCompletePanelProps): React.JSX.Element {
  const queryClient = useQueryClient();
  const run = useQuery({
    queryKey: ["research-run", runId],
    queryFn: () => apiRequest<ResearchRunArtifact>(`/research-runs/${runId}`),
  });
  const company = useQuery({
    queryKey: ["company", companyId],
    queryFn: () => apiRequest<CompanySummary>(`/companies/${companyId}`),
  });
  const track = useMutation({
    mutationFn: () =>
      apiRequest(`/companies/${companyId}/tracking`, {
        method: "PUT",
        body: JSON.stringify({ monitoring_preferences: { news: true } }),
      }),
    onSuccess: () => invalidateResearchSummaries(queryClient),
  });
  const isTracked = company.data?.is_tracked === true || track.isSuccess;
  const companyName = company.data?.display_name ?? "the company";

  return (
    <section
      aria-label="Report ready"
      className="surface-card flex flex-col gap-4 border-[var(--fact-border)] px-4 py-4 sm:flex-row sm:items-center sm:px-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal text-white">
          <Check aria-hidden="true" size={16} strokeWidth={2.5} />
        </span>
        <div className="min-w-0">
          <h2 className="font-serif text-lg leading-tight">Report saved</h2>
          <p className="mt-0.5 text-sm text-ink-secondary">
            {companyName}'s dossier is in {workspaceName}.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          to="/companies/$companyId"
          params={{ companyId }}
          className="button-primary"
        >
          Open dossier <ArrowRight aria-hidden="true" size={16} />
        </Link>
        {run.data?.comparison_id ? (
          <Link
            to="/comparisons/$comparisonId"
            params={{ comparisonId: run.data.comparison_id }}
            className="button-secondary"
          >
            <Table2 aria-hidden="true" size={16} /> Comparison
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => track.mutate()}
          disabled={isTracked || track.isPending || company.isPending}
          className="button-secondary"
        >
          {isTracked ? (
            <BookmarkCheck aria-hidden="true" size={16} />
          ) : (
            <BookmarkPlus aria-hidden="true" size={16} />
          )}
          {isTracked ? "Tracked" : track.isPending ? "Tracking…" : "Track"}
        </button>
        <Link
          to="/workspaces/$workspaceId"
          params={{ workspaceId }}
          className="button-secondary"
        >
          <FolderOpen aria-hidden="true" size={16} /> Workspace
        </Link>
      </div>
      {track.error ? (
        <p role="alert" className="text-sm text-red-800">
          {track.error.message}
        </p>
      ) : null}
    </section>
  );
}
