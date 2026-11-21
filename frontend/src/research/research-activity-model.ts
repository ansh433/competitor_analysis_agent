import type {
  ResearchStageView,
  ToolExecutionView,
} from "../components/research-progress";

/** Lifecycle of the run as the Research screen presents it. */
export type RunStatus = "idle" | "running" | "completed" | "paused" | "failed";

export type StepState = "pending" | "active" | "complete";

export const SETUP_STAGES = [
  { name: "validate_request", label: "Validate" },
  { name: "resolve_company", label: "Resolve company" },
  { name: "create_research_plan", label: "Plan" },
] as const;

export const BRANCH_STAGES = [
  { name: "discover_competitors", label: "Competitors", noun: "competitors" },
  {
    name: "research_official_sources",
    label: "Official sources",
    noun: "official sources",
  },
  {
    name: "research_product_and_pricing",
    label: "Product & pricing",
    noun: "pricing",
  },
  { name: "research_news_and_events", label: "News & events", noun: "news" },
] as const;

/**
 * Post-branch stages, one segment each. The gap loop and the revision loop
 * fold into the step that triggers them so repeated passes do not add steps.
 */
export const SYNTHESIS_STEPS = [
  { label: "Normalize evidence", stages: ["normalize_evidence"] },
  {
    label: "Profile competitors",
    stages: ["research_discovered_competitors"],
  },
  { label: "Build comparison", stages: ["build_comparison"] },
  {
    label: "Close evidence gaps",
    stages: ["identify_evidence_gaps", "targeted_gap_research"],
  },
  { label: "Write dossier", stages: ["synthesize_dossier"] },
  {
    label: "Verify citations",
    stages: ["verify_claims_and_citations", "revise_dossier"],
  },
  { label: "Save dossier", stages: ["persist_artifacts"] },
] as const;

const STAGE_HEADLINES: Record<string, string> = {
  validate_request: "Validating the research brief…",
  resolve_company: "Resolving company identity…",
  create_research_plan: "Planning the research…",
  normalize_evidence: "Normalizing evidence…",
  research_discovered_competitors: "Profiling discovered competitors…",
  build_comparison: "Building the comparison matrix…",
  identify_evidence_gaps: "Checking for evidence gaps…",
  targeted_gap_research: "Closing evidence gaps…",
  synthesize_dossier: "Writing the dossier…",
  verify_claims_and_citations: "Verifying claims & citations…",
  revise_dossier: "Revising unsupported claims…",
  persist_artifacts: "Saving the dossier…",
};

const BRANCH_NAMES = new Set<string>(BRANCH_STAGES.map((stage) => stage.name));

export interface ActivityModel {
  stageState: (name: string) => StepState;
  setup: { steps: StepState[]; isComplete: boolean };
  branches: StepState[];
  synthesis: {
    steps: StepState[];
    hasStarted: boolean;
    isComplete: boolean;
    currentLabel: string | null;
  };
  milestonesComplete: number;
  milestonesTotal: number;
  headline: string;
}

/**
 * Collapse the raw stage list (which repeats names for looped stages) into
 * phase-aware step states. A resumed run never re-emits earlier stages, so a
 * phase also counts as complete once any later phase has been reached.
 */
export function buildActivityModel(
  stages: ResearchStageView[],
  status: RunStatus,
): ActivityModel {
  const seen = new Map<string, StepState>();
  for (const stage of stages) {
    const previous = seen.get(stage.name);
    if (stage.status === "active" || previous === "active") {
      seen.set(stage.name, "active");
    } else {
      seen.set(stage.name, "complete");
    }
  }
  const isDone = status === "completed";
  const stageState = (name: string): StepState => seen.get(name) ?? "pending";

  const reachedSynthesis = SYNTHESIS_STEPS.some((step) =>
    step.stages.some((name) => seen.has(name)),
  );
  const reachedBranches =
    reachedSynthesis || [...seen.keys()].some((name) => BRANCH_NAMES.has(name));

  const setupSteps = SETUP_STAGES.map(({ name }) => {
    const state = stageState(name);
    return state === "pending" && (reachedBranches || isDone)
      ? "complete"
      : state;
  });
  const setupComplete = setupSteps.every((state) => state === "complete");

  const branches = BRANCH_STAGES.map(({ name }) => {
    const state = stageState(name);
    return state === "pending" && (reachedSynthesis || isDone)
      ? "complete"
      : state;
  });

  const lastSeenIndex = SYNTHESIS_STEPS.reduce(
    (latest, step, index) =>
      step.stages.some((name) => seen.has(name)) ? index : latest,
    -1,
  );
  const synthesisSteps = SYNTHESIS_STEPS.map((step, index): StepState => {
    if (isDone) return "complete";
    const states = step.stages.map(stageState);
    if (states.includes("active")) return "active";
    if (states.includes("complete")) return "complete";
    // Optional or resumed-past steps read as complete once a later step ran.
    return index < lastSeenIndex ? "complete" : "pending";
  });
  const synthesisComplete = synthesisSteps.every(
    (state) => state === "complete",
  );
  const activeSynthesis = synthesisSteps.indexOf("active");

  const milestones = [
    setupComplete,
    ...branches.map((state) => state === "complete"),
    synthesisSteps.slice(0, 4).every((state) => state === "complete"),
    synthesisSteps.slice(4).every((state) => state === "complete"),
  ];

  return {
    stageState,
    setup: { steps: setupSteps, isComplete: setupComplete },
    branches,
    synthesis: {
      steps: synthesisSteps,
      hasStarted: reachedSynthesis || isDone,
      isComplete: synthesisComplete,
      currentLabel:
        activeSynthesis >= 0
          ? (SYNTHESIS_STEPS[activeSynthesis]?.label ?? null)
          : null,
    },
    milestonesComplete: milestones.filter(Boolean).length,
    milestonesTotal: milestones.length,
    headline: buildHeadline(seen, status, stages.at(-1)?.name),
  };
}

function buildHeadline(
  seen: Map<string, StepState>,
  status: RunStatus,
  lastStageName: string | undefined,
): string {
  if (status === "completed") return "Research complete";
  if (status === "paused") return "Research paused";
  if (status === "failed") return "Research stopped";
  if (status === "idle") return "Ready to research";
  const active = [...seen.entries()]
    .filter(([, state]) => state === "active")
    .map(([name]) => name);
  const activeBranches = BRANCH_STAGES.filter(({ name }) =>
    active.includes(name),
  ).map(({ noun }) => noun);
  if (activeBranches.length > 0)
    return `Researching ${joinNatural(activeBranches)}…`;
  const latest = active.at(-1);
  // Between a stage ending and the next starting, keep the last headline
  // instead of flickering back to a generic one.
  const current = latest ?? lastStageName;
  if (current && !BRANCH_NAMES.has(current))
    return STAGE_HEADLINES[current] ?? `${humanizeName(current)}…`;
  return current ? "Wrapping up research branches…" : "Starting research…";
}

function joinNatural(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} & ${items.at(-1)}`;
}

/** `fetch_web_page` → `fetch web page`. */
export function humanizeName(name: string): string {
  return name.replaceAll("_", " ");
}

/** `761 ms` below one second, `16.8s` from one second up. */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) return `${Math.round(milliseconds)} ms`;
  return `${(milliseconds / 1000).toFixed(1)}s`;
}

/** `0:42`, `12:05`, `1:02:09`. */
export function formatElapsed(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

export interface ToolGroup {
  name: string;
  calls: ToolExecutionView[];
  activeCount: number;
  failedCount: number;
  totalMs: number;
}

/** Group tool calls by name, in order of first appearance. */
export function groupToolCalls(tools: ToolExecutionView[]): ToolGroup[] {
  const groups = new Map<string, ToolGroup>();
  for (const tool of tools) {
    const group = groups.get(tool.name) ?? {
      name: tool.name,
      calls: [],
      activeCount: 0,
      failedCount: 0,
      totalMs: 0,
    };
    group.calls.push(tool);
    if (tool.status === "active") group.activeCount += 1;
    if (tool.status === "failed") group.failedCount += 1;
    group.totalMs += tool.executionTimeMs ?? 0;
    groups.set(tool.name, group);
  }
  return [...groups.values()];
}
