import { useNavigate, useSearch } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";

import { ResearchProgress } from "../components/research-progress";
import {
  MODEL_TIER_LABELS,
  ResearchBriefForm,
} from "../components/research/research-brief-form";
import {
  type RunBrief,
  RunBriefBar,
} from "../components/research/run-brief-bar";
import {
  DEMO_MID_PARALLEL_AT,
  DEMO_RUN_DURATION_MS,
  demoEventsUntil,
  replayDemoStream,
} from "../demo/demo-research-stream";
import {
  type ResearchViewState,
  applyPayload,
  initialResearchState,
} from "../research/research-view-state";
import type { WorkspaceSummary } from "../research/types";
import { deriveRunStatus } from "./research-start-page";

export type DemoResearchMode = "idle" | "running" | "completed" | "live";

export interface DemoResearchSearch {
  state?: DemoResearchMode;
  chrome?: boolean;
}

const demoWorkspaces: WorkspaceSummary[] = [
  {
    id: "demo-workspace",
    name: "Project management market",
    description: null,
    created_at: "2026-12-05T12:00:00Z",
    updated_at: "2026-12-05T12:00:00Z",
  },
];

const defaultBrief: RunBrief = {
  company: "northstar.example.com",
  objective:
    "Assess differentiation and pricing against Taskboard Suite and Acme Collaboration for a Q1 market-entry decision.",
  workspaceId: "demo-workspace",
  workspaceName: "Project management market",
  modelTier: "standard",
  modelTierLabel: MODEL_TIER_LABELS.standard ?? "Standard research",
};

const modes: Array<{ value: DemoResearchMode; label: string }> = [
  { value: "idle", label: "Idle" },
  { value: "running", label: "Running" },
  { value: "completed", label: "Completed" },
  { value: "live", label: "Replay live" },
];

/**
 * The Research screen driven by a scripted Protobuf event stream instead of
 * the API, so every state can be inspected without starting a real run.
 */
export function DemoResearchPage(): React.JSX.Element {
  const search = useSearch({ strict: false }) as DemoResearchSearch;
  const navigate = useNavigate();
  const mode: DemoResearchMode = search.state ?? "live";
  const showChrome = search.chrome !== false;

  const [research, setResearch] =
    useState<ResearchViewState>(initialResearchState);
  const [isRunning, setIsRunning] = useState(false);
  const [brief, setBrief] = useState<RunBrief | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: replayKey restarts the replay on demand.
  useEffect(() => {
    setIsFormOpen(false);
    if (mode === "idle") {
      setResearch(initialResearchState);
      setIsRunning(false);
      setBrief(null);
      setStartedAt(null);
      return;
    }
    setBrief((current) => current ?? defaultBrief);
    if (mode === "running" || mode === "completed") {
      const until =
        mode === "running" ? DEMO_MID_PARALLEL_AT : DEMO_RUN_DURATION_MS;
      setResearch(
        demoEventsUntil(until).reduce(
          (state, event) => applyPayload(state, event.payload),
          initialResearchState,
        ),
      );
      setIsRunning(mode === "running");
      setStartedAt(Date.now() - until);
      return;
    }
    setResearch(initialResearchState);
    setIsRunning(true);
    setStartedAt(Date.now());
    return replayDemoStream((event) => {
      setResearch((current) => applyPayload(current, event.payload));
      if (event.payload.kind === "finished") setIsRunning(false);
    });
  }, [mode, replayKey]);

  function selectMode(next: DemoResearchMode): void {
    if (next === mode && next === "live") setReplayKey((key) => key + 1);
    void navigate({
      to: "/demo/research",
      search: { state: next, ...(showChrome ? {} : { chrome: false }) },
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const workspaceId = String(data.get("workspaceId") ?? "");
    const modelTier = String(data.get("modelTier") ?? "standard");
    setBrief({
      company: String(data.get("company") ?? ""),
      objective: String(data.get("objective") ?? ""),
      workspaceId,
      workspaceName:
        demoWorkspaces.find((item) => item.id === workspaceId)?.name ?? "",
      modelTier,
      modelTierLabel: MODEL_TIER_LABELS[modelTier] ?? modelTier,
    });
    if (mode === "live") setReplayKey((key) => key + 1);
    else
      void navigate({
        to: "/demo/research",
        search: { state: "live", ...(showChrome ? {} : { chrome: false }) },
      });
  }

  const status = deriveRunStatus(research, isRunning);
  const hasRun = brief !== null && (isRunning || research.stages.length > 0);
  const showForm = !hasRun || isFormOpen;

  return (
    <section className="mx-auto max-w-5xl">
      {showChrome ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-dashed border-hairline bg-surface/70 px-3 py-2">
          <p className="eyebrow">Demo · scripted stream</p>
          <fieldset className="flex gap-1 rounded-[var(--radius-control)] bg-subtle/70 p-0.5 text-xs">
            <legend className="sr-only">Demo state</legend>
            {modes.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => selectMode(item.value)}
                aria-pressed={mode === item.value}
                className={`min-h-8 rounded-[6px] px-2.5 font-medium ${mode === item.value ? "bg-pine text-white" : "text-ink-secondary hover:text-ink"}`}
              >
                {item.label}
              </button>
            ))}
          </fieldset>
        </div>
      ) : null}

      <header>
        <h1 className="page-title">Start research</h1>
        <p
          className={`mt-3 max-w-xl text-sm leading-6 text-ink-secondary ${hasRun ? "hidden sm:block" : ""}`}
        >
          Define the company and the decision to investigate.
        </p>
      </header>

      <div className="mt-5 min-w-0 space-y-4 sm:mt-8 sm:space-y-6">
        {hasRun && brief ? (
          <RunBriefBar
            brief={brief}
            status={status}
            isFormOpen={isFormOpen}
            onToggleForm={() => setIsFormOpen((open) => !open)}
          />
        ) : null}
        {showForm ? (
          <ResearchBriefForm
            key={brief ? `${brief.company}-${startedAt}` : "initial"}
            workspaces={demoWorkspaces}
            defaults={{
              company: brief?.company ?? defaultBrief.company,
              objective: brief?.objective ?? defaultBrief.objective,
              workspaceId: brief?.workspaceId ?? defaultBrief.workspaceId,
              modelTier: brief?.modelTier ?? "standard",
            }}
            isDisabled={false}
            isSubmitDisabled={isRunning}
            isRunning={isRunning}
            onSubmit={handleSubmit}
          />
        ) : null}
        {isRunning || research.stages.length > 0 ? (
          <ResearchProgress
            key={`${mode}-${replayKey}`}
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
