import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import type { ResearchRunSummary } from "../research/types";
import { RunStatusChip, formatShortDate } from "./status-chip";

/** One research run as a row linking to its company's dossier. */
export function RunRow({
  run,
  showWorkspace = true,
}: {
  run: ResearchRunSummary;
  showWorkspace?: boolean;
}): React.JSX.Element {
  const date = run.completed_at ?? run.created_at;
  return (
    <li>
      <Link
        to="/companies/$companyId"
        params={{ companyId: run.company_id }}
        className="group flex min-h-20 items-center gap-4 rounded-xl border border-hairline bg-surface px-4 py-3.5 shadow-quiet hover:bg-subtle/40 sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <strong className="min-w-0 truncate font-serif text-lg font-medium leading-tight">
              {run.company_name}
            </strong>
            <RunStatusChip status={run.status} />
          </span>
          <span className="mt-1 block truncate text-sm text-ink-secondary">
            {run.objective}
          </span>
          <span className="telemetry mt-1 block truncate text-xs text-ink-muted">
            {formatShortDate(date)}
            {showWorkspace ? ` · ${run.workspace_name}` : ""}
            {run.status === "completed" && run.confidence_score !== null
              ? ` · ${Math.round(run.confidence_score * 100)}% confidence`
              : ""}
            {run.status === "paused" && run.resume_stage
              ? ` · resume from ${run.resume_stage.replaceAll("_", " ")}`
              : ""}
          </span>
        </span>
        <ArrowRight
          aria-hidden="true"
          size={16}
          className="shrink-0 text-ink-secondary group-hover:translate-x-0.5 group-hover:text-teal"
        />
      </Link>
    </li>
  );
}

export function EmptyState({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="rounded-xl border border-dashed border-hairline bg-surface/60 px-5 py-6 text-sm leading-6 text-ink-secondary">
      {children}
    </div>
  );
}
