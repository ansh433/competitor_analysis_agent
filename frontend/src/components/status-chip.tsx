import type { CompanySummary, ResearchRunStatus } from "../research/types";

type Tone = "ready" | "active" | "warning" | "danger" | "neutral";

const toneClasses: Record<Tone, string> = {
  ready:
    "border-[var(--fact-border)] bg-[var(--fact-bg)] text-[var(--fact-text)]",
  active: "border-[var(--fact-border)] bg-surface text-[var(--fact-text)]",
  warning:
    "border-[var(--inference-border)] bg-[var(--inference-bg)] text-[var(--inference-text)]",
  danger: "border-red-200 bg-red-50 text-red-800",
  neutral:
    "border-[var(--unavailable-border)] bg-[var(--unavailable-bg)] text-[var(--unavailable-text)]",
};

const runLabels: Record<ResearchRunStatus, { label: string; tone: Tone }> = {
  pending: { label: "Queued", tone: "active" },
  running: { label: "Researching…", tone: "active" },
  paused: { label: "Paused", tone: "warning" },
  completed: { label: "Report ready", tone: "ready" },
  failed: { label: "Failed", tone: "danger" },
};

/** Plain-language state of a company, from its status and latest run. */
export function describeCompanyState(company: CompanySummary): {
  label: string;
  tone: Tone;
} {
  const run = company.latest_run;
  if (company.research_status === "in_progress") return runLabels.running;
  if (run) return runLabels[run.status];
  if (company.research_status === "researched")
    return { label: "Report ready", tone: "ready" };
  if (company.research_status === "needs_refresh")
    return { label: "Needs refresh", tone: "warning" };
  if (company.competitor_of?.length)
    return { label: "Discovered", tone: "neutral" };
  return { label: "Not researched", tone: "neutral" };
}

export function StatusChip({
  label,
  tone,
}: {
  label: string;
  tone: Tone;
}): React.JSX.Element {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium ${toneClasses[tone]}`}
    >
      {label}
    </span>
  );
}

export function RunStatusChip({
  status,
}: {
  status: ResearchRunStatus;
}): React.JSX.Element {
  return <StatusChip {...runLabels[status]} />;
}

export function CompanyStatusChip({
  company,
}: {
  company: CompanySummary;
}): React.JSX.Element {
  return <StatusChip {...describeCompanyState(company)} />;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const dateWithYearFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** `Dec 5`, or `Dec 5, 2025` outside the current year. */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return date.getFullYear() === new Date().getFullYear()
    ? dateFormatter.format(date)
    : dateWithYearFormatter.format(date);
}
