import { ChevronUp, Pencil, Plus } from "lucide-react";

import type { RunStatus } from "../../research/research-activity-model";

export interface RunBrief {
  company: string;
  objective: string;
  workspaceId: string;
  workspaceName: string;
  modelTier: string;
  modelTierLabel: string;
}

interface RunBriefBarProps {
  brief: RunBrief;
  status: RunStatus;
  isFormOpen: boolean;
  onToggleForm: () => void;
  /** Optional one-line note under the objective, e.g. "safe to leave". */
  note?: string;
}

/** Compact summary of the submitted brief while a run is active or done. */
export function RunBriefBar({
  brief,
  status,
  isFormOpen,
  onToggleForm,
  note,
}: RunBriefBarProps): React.JSX.Element {
  const isRunning = status === "running";
  const ToggleIcon = isFormOpen ? ChevronUp : isRunning ? Pencil : Plus;
  return (
    <section
      aria-label="Research brief"
      className="surface-card flex min-w-0 items-start gap-3 px-4 py-3 sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="min-w-0 max-w-full truncate font-serif text-lg leading-tight text-ink">
            {brief.company}
          </h2>
          <span className="inline-flex max-w-full items-center rounded-full border border-[var(--fact-border)] bg-[var(--fact-bg)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--fact-text)]">
            {brief.modelTierLabel}
          </span>
          {brief.workspaceName ? (
            <span className="inline-flex min-w-0 max-w-[12rem] items-center truncate rounded-full border border-hairline bg-subtle/60 px-2 py-0.5 text-[0.6875rem] font-medium text-ink-secondary">
              <span className="truncate">{brief.workspaceName}</span>
            </span>
          ) : null}
        </div>
        <p
          className="mt-1 truncate text-sm text-ink-secondary"
          title={brief.objective}
        >
          {brief.objective}
        </p>
        {note ? (
          <p className="mt-1 truncate text-xs text-ink-muted">{note}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onToggleForm}
        aria-expanded={isFormOpen}
        aria-controls="research-brief-form"
        className="button-secondary shrink-0 px-3"
      >
        <ToggleIcon aria-hidden="true" size={15} />
        {isFormOpen ? (
          "Hide"
        ) : isRunning ? (
          "Edit"
        ) : (
          <>
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New research</span>
          </>
        )}
      </button>
    </section>
  );
}
