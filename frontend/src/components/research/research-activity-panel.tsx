import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  CircleDashed,
  Newspaper,
  Swords,
  Tags,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  BRANCH_STAGES,
  type RunStatus,
  SETUP_STAGES,
  SYNTHESIS_STEPS,
  type StepState,
  buildActivityModel,
  formatDuration,
  formatElapsed,
  groupToolCalls,
  humanizeName,
} from "../../research/research-activity-model";
import type {
  ResearchStageView,
  ToolExecutionView,
} from "../research-progress";

interface ResearchActivityPanelProps {
  stages: ResearchStageView[];
  tools: ToolExecutionView[];
  status: RunStatus;
  /** Epoch milliseconds when the run started; null hides the clock. */
  startedAt: number | null;
}

const BRANCH_ICONS = {
  discover_competitors: Swords,
  research_official_sources: Building2,
  research_product_and_pricing: Tags,
  research_news_and_events: Newspaper,
} as const;

/** Live, phase-aware summary of a research run's stages and tool calls. */
export function ResearchActivityPanel({
  stages,
  tools,
  status,
  startedAt,
}: ResearchActivityPanelProps): React.JSX.Element {
  const model = useMemo(
    () => buildActivityModel(stages, status),
    [stages, status],
  );
  const [isOpen, setIsOpen] = useState(true);

  const elapsed = useElapsedSeconds(startedAt, status === "running");

  return (
    <section
      aria-label="Research activity"
      className="surface-card min-w-0 overflow-hidden"
    >
      <header className="flex h-16 items-center gap-3 px-4 sm:px-5">
        <StatusIndicator status={status} />
        <p
          aria-live="polite"
          className="line-clamp-2 min-w-0 flex-1 text-sm font-medium leading-5 text-ink"
        >
          {model.headline}
        </p>
        <span className="telemetry shrink-0 text-xs text-ink-secondary">
          <span className="sr-only">Milestones complete: </span>
          {model.milestonesComplete}/{model.milestonesTotal}
        </span>
        {startedAt !== null ? (
          <span className="telemetry w-11 shrink-0 text-right text-xs text-ink-muted">
            <span className="sr-only">Elapsed: </span>
            {formatElapsed(elapsed)}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls="research-activity-body"
          aria-label={isOpen ? "Collapse activity" : "Expand activity"}
          className="-mr-2 grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] text-ink-secondary hover:bg-subtle hover:text-ink"
        >
          <ChevronDown
            aria-hidden="true"
            size={18}
            className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
      </header>

      {isOpen ? (
        <div id="research-activity-body">
          <div className="space-y-3 border-t border-hairline px-4 py-3.5 sm:px-5">
            <SetupPhase
              steps={model.setup.steps}
              isComplete={model.setup.isComplete}
            />
            <ol
              aria-label="Parallel research branches"
              className="grid grid-cols-2 gap-2"
            >
              {BRANCH_STAGES.map((branch, index) => (
                <BranchTile
                  key={branch.name}
                  label={branch.label}
                  icon={BRANCH_ICONS[branch.name]}
                  state={model.branches[index] ?? "pending"}
                />
              ))}
            </ol>
            <SynthesisPhase model={model.synthesis} />
          </div>
          <ToolTrace tools={tools} />
        </div>
      ) : null}
    </section>
  );
}

function useElapsedSeconds(
  startedAt: number | null,
  isTicking: boolean,
): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!isTicking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isTicking]);
  return startedAt === null ? 0 : (now - startedAt) / 1000;
}

function StatusIndicator({ status }: { status: RunStatus }): React.JSX.Element {
  if (status === "completed")
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-teal text-white">
        <Check aria-hidden="true" size={14} strokeWidth={2.5} />
      </span>
    );
  if (status === "paused" || status === "failed")
    return (
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-full ${status === "paused" ? "bg-amber-100 text-amber-800" : "bg-red-50 text-red-800"}`}
      >
        <AlertTriangle aria-hidden="true" size={14} />
      </span>
    );
  return (
    <span className="relative grid size-6 shrink-0 place-items-center">
      {status === "running" ? (
        <span className="absolute size-3 rounded-full bg-teal/30 motion-safe:animate-ping" />
      ) : null}
      <span
        className={`relative size-2.5 rounded-full ${status === "running" ? "bg-teal" : "bg-ink-muted/40"}`}
      />
    </span>
  );
}

function StepIcon({
  state,
  size = 15,
}: { state: StepState; size?: number }): React.JSX.Element {
  if (state === "complete")
    return (
      <Check
        aria-hidden="true"
        className="shrink-0 text-teal"
        size={size}
        strokeWidth={2.25}
      />
    );
  if (state === "active")
    return (
      <CircleDashed
        aria-hidden="true"
        className="shrink-0 text-teal motion-safe:animate-spin"
        size={size}
      />
    );
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <span className="size-[7px] rounded-full border border-ink-muted/50" />
    </span>
  );
}

const stateLabel: Record<StepState, string> = {
  pending: "waiting",
  active: "running",
  complete: "done",
};

function SetupPhase({
  steps,
  isComplete,
}: {
  steps: StepState[];
  isComplete: boolean;
}): React.JSX.Element {
  if (isComplete)
    return (
      <p className="flex h-8 items-center gap-2 text-sm text-ink-secondary">
        <StepIcon state="complete" />
        Setup &amp; plan complete
      </p>
    );
  return (
    <ol aria-label="Setup" className="flex h-8 min-w-0 items-center gap-1.5">
      {SETUP_STAGES.map((stage, index) => {
        const state = steps[index] ?? "pending";
        return (
          <li key={stage.name} className="flex min-w-0 items-center gap-1.5">
            {index > 0 ? (
              <span
                aria-hidden="true"
                className={`h-px w-3 shrink-0 sm:w-6 ${state === "pending" ? "bg-hairline" : "bg-teal/50"}`}
              />
            ) : null}
            <StepIcon state={state} size={14} />
            <span
              className={`truncate text-xs sm:text-sm ${state === "pending" ? "text-ink-muted" : "text-ink"}`}
            >
              {stage.label}
              <span className="sr-only">, {stateLabel[state]}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BranchTile({
  label,
  icon: Icon,
  state,
}: {
  label: string;
  icon: typeof Swords;
  state: StepState;
}): React.JSX.Element {
  const tone =
    state === "active"
      ? "border-[var(--fact-border)] bg-[var(--fact-bg)]"
      : state === "complete"
        ? "border-hairline bg-surface"
        : "border-dashed border-hairline bg-subtle/30";
  return (
    <li
      className={`flex h-14 min-w-0 items-center gap-2.5 rounded-[var(--radius-control)] border px-2.5 transition-colors duration-300 sm:px-3 ${tone}`}
    >
      <Icon
        aria-hidden="true"
        size={17}
        strokeWidth={1.8}
        className={`shrink-0 ${state === "pending" ? "text-ink-muted" : "text-teal"}`}
      />
      <span className="min-w-0 flex-1">
        <strong
          className={`block truncate text-[0.8125rem] font-medium leading-tight ${state === "pending" ? "text-ink-secondary" : "text-ink"}`}
        >
          {label}
        </strong>
        <span className="telemetry block text-[0.6875rem] leading-tight text-ink-muted">
          {state === "active"
            ? "Running"
            : state === "complete"
              ? "Done"
              : "Queued"}
        </span>
      </span>
      <span className="hidden sm:block">
        <StepIcon state={state} size={14} />
      </span>
    </li>
  );
}

function SynthesisPhase({
  model,
}: {
  model: ReturnType<typeof buildActivityModel>["synthesis"];
}): React.JSX.Element {
  if (model.isComplete)
    return (
      <p className="flex h-8 items-center gap-2 text-sm text-ink-secondary">
        <StepIcon state="complete" />
        Analysis, verification &amp; save complete
      </p>
    );
  const done = model.steps.filter((state) => state === "complete").length;
  return (
    <div className="flex h-8 min-w-0 items-center gap-3">
      <span
        className={`w-32 shrink-0 truncate text-xs sm:w-40 sm:text-sm ${model.hasStarted ? "text-ink" : "text-ink-muted"}`}
      >
        {model.currentLabel ??
          (model.hasStarted ? "Analysis" : "Analysis & synthesis")}
      </span>
      <ol
        aria-label={`Analysis and synthesis, ${done} of ${model.steps.length} steps done`}
        className="flex min-w-0 flex-1 gap-1"
      >
        {SYNTHESIS_STEPS.map((step, index) => {
          const state = model.steps[index] ?? "pending";
          return (
            <li
              key={step.label}
              title={step.label}
              className={`h-1.5 flex-1 rounded-full ${state === "complete" ? "bg-teal" : state === "active" ? "bg-teal/45 motion-safe:animate-pulse" : "bg-subtle"}`}
            >
              <span className="sr-only">
                {step.label}, {stateLabel[state]}
              </span>
            </li>
          );
        })}
      </ol>
      <span className="telemetry w-7 shrink-0 text-right text-xs text-ink-muted">
        {done}/{model.steps.length}
      </span>
    </div>
  );
}

function ToolTrace({
  tools,
}: { tools: ToolExecutionView[] }): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const groups = useMemo(() => groupToolCalls(tools), [tools]);
  const activeNames = groups
    .filter((group) => group.activeCount > 0)
    .map((group) => humanizeName(group.name));
  const failedCount = groups.reduce((sum, group) => sum + group.failedCount, 0);

  function toggleGroup(name: string): void {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  return (
    <div className="border-t border-hairline bg-subtle/35 text-xs">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls="research-tool-trace"
        disabled={tools.length === 0}
        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-ink-secondary hover:bg-subtle/60 disabled:cursor-default disabled:hover:bg-transparent sm:px-5"
      >
        <span className="min-w-0 flex-1 truncate">
          {tools.length === 0 ? (
            "No tool calls yet"
          ) : activeNames.length > 0 ? (
            <>
              <span className="font-medium text-teal">Running:</span>{" "}
              {activeNames.join(", ")}
            </>
          ) : (
            "Tool trace"
          )}
        </span>
        <span className="telemetry min-w-[8rem] shrink-0 text-right">
          {tools.length} {tools.length === 1 ? "call" : "calls"}
          {failedCount > 0 ? (
            <span className="text-red-800"> · {failedCount} failed</span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={15}
          className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""} ${tools.length === 0 ? "invisible" : ""}`}
        />
      </button>
      {isOpen ? (
        <ul
          id="research-tool-trace"
          aria-label="Tool calls"
          className="max-h-56 overflow-y-auto overscroll-contain border-t border-hairline bg-surface"
        >
          {groups.map((group) => {
            const isGroupOpen = openGroups.has(group.name);
            const groupId = `tool-group-${group.name}`;
            return (
              <li
                key={group.name}
                className="border-b border-hairline last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.name)}
                  aria-expanded={isGroupOpen}
                  aria-controls={groupId}
                  className="flex min-h-10 w-full items-center gap-2 px-4 text-left hover:bg-subtle/40 sm:px-5"
                >
                  <ChevronDown
                    aria-hidden="true"
                    size={14}
                    className={`shrink-0 text-ink-muted transition-transform duration-200 ${isGroupOpen ? "" : "-rotate-90"}`}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {humanizeName(group.name)}
                    <span className="telemetry ml-1.5 text-xs text-ink-muted">
                      ×{group.calls.length}
                    </span>
                  </span>
                  {group.activeCount > 0 ? (
                    <span className="telemetry shrink-0 rounded-full bg-[var(--fact-bg)] px-2 py-0.5 text-[0.6875rem] text-[var(--fact-text)]">
                      {group.activeCount} running
                    </span>
                  ) : null}
                  {group.failedCount > 0 ? (
                    <span className="telemetry shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[0.6875rem] text-red-800">
                      {group.failedCount} failed
                    </span>
                  ) : null}
                  <span className="telemetry w-16 shrink-0 text-right text-xs text-ink-secondary">
                    {group.totalMs > 0 ? formatDuration(group.totalMs) : "—"}
                  </span>
                </button>
                {isGroupOpen ? (
                  <ol id={groupId} className="pb-1.5">
                    {group.calls.map((call, index) => (
                      <li
                        key={call.executionId}
                        className="flex min-h-7 items-center gap-2 pl-10 pr-4 text-xs text-ink-secondary sm:pr-5"
                      >
                        <span className="telemetry w-7 text-ink-muted">
                          #{index + 1}
                        </span>
                        <span className="telemetry min-w-0 flex-1 truncate text-ink-muted">
                          {call.executionId.slice(0, 8)}
                        </span>
                        <span
                          className={`telemetry w-16 text-right ${call.status === "failed" ? "text-red-800" : call.status === "active" ? "text-teal" : ""}`}
                        >
                          {call.status === "active"
                            ? "Running"
                            : call.status === "failed"
                              ? "Failed"
                              : formatDuration(call.executionTimeMs ?? 0)}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
