import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, X } from "lucide-react";
import { useState } from "react";

import { EmptyState, RunRow } from "../components/run-list";
import { formatShortDate } from "../components/status-chip";
import { type TierQuota, useQuotaStatus } from "../quotas/use-quota";
import {
  dismissChecklist,
  hasReviewedDossier,
  isChecklistDismissed,
} from "../research/onboarding-progress";
import {
  useOnboarding,
  useResearchRuns,
  useWorkspaces,
} from "../research/queries";
import type { OnboardingState } from "../research/types";

export function DashboardPage(): React.JSX.Element {
  const onboarding = useOnboarding();
  const activeRuns = useResearchRuns({
    status: ["pending", "running", "paused"],
    limit: 5,
  });
  const recentReports = useResearchRuns({ status: ["completed"], limit: 5 });
  const workspaces = useWorkspaces();
  const quota = useQuotaStatus();
  const [isDismissed, setIsDismissed] = useState(isChecklistDismissed);

  const active = activeRuns.data?.research_runs ?? [];
  const reports = recentReports.data?.research_runs ?? [];

  return (
    <section className="mx-auto max-w-5xl">
      <header className="hidden lg:block">
        <h1 className="page-title">Home</h1>
      </header>

      <div className="grid items-start gap-8 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
        <div className="min-w-0 space-y-10">
          {onboarding.data && !isDismissed ? (
            <GettingStarted
              state={onboarding.data}
              onDismiss={() => {
                dismissChecklist();
                setIsDismissed(true);
              }}
            />
          ) : null}

          <Link
            to="/research"
            className="pressable group block rounded-[var(--radius-card-lg)] bg-pine p-6 text-white shadow-quiet-lg sm:p-8"
          >
            <h2 className="max-w-sm font-serif text-3xl font-medium leading-tight">
              Start a company brief
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-white/80">
              Investigate a company, its competitors, and the evidence behind
              your next decision.
            </p>
            <span className="mt-8 inline-flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] bg-canvas px-4 py-2 text-sm font-semibold text-pine">
              Begin research
              <ArrowRight
                className="group-hover:translate-x-0.5"
                aria-hidden="true"
                size={16}
              />
            </span>
          </Link>

          {active.length > 0 ? (
            <section aria-labelledby="in-progress-title">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <h2 id="in-progress-title" className="section-title">
                  In progress
                </h2>
              </div>
              <ul className="mt-3 space-y-3">
                {active.map((run) => (
                  <RunRow key={run.id} run={run} />
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="recent-reports-title">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
              <h2 id="recent-reports-title" className="section-title">
                Recent reports
              </h2>
              {reports.length > 0 ? (
                <Link to="/reports" className="text-link text-sm">
                  All reports
                </Link>
              ) : null}
            </div>
            <ul className="mt-3 space-y-3">
              {recentReports.isLoading ? (
                <li className="py-4 text-sm text-ink-secondary">
                  Loading reports…
                </li>
              ) : null}
              {reports.map((run) => (
                <RunRow key={run.id} run={run} />
              ))}
            </ul>
            {recentReports.data && reports.length === 0 ? (
              <EmptyState>
                Finished reports appear here. Your first one takes a few
                minutes.
              </EmptyState>
            ) : null}
          </section>
        </div>

        <aside className="min-w-0 space-y-8" aria-label="Account summary">
          {quota.data ? <AllowanceCard tiers={quota.data.tiers} /> : null}
          <section aria-labelledby="home-workspaces-title">
            <div className="flex items-center justify-between border-b border-hairline pb-2">
              <h2
                id="home-workspaces-title"
                className="font-serif text-lg font-medium"
              >
                Workspaces
              </h2>
              <Link to="/workspaces" className="text-link text-sm">
                View all
              </Link>
            </div>
            <ul className="mt-2">
              {workspaces.data?.workspaces.slice(0, 5).map((workspace) => (
                <li key={workspace.id}>
                  <Link
                    to="/workspaces/$workspaceId"
                    params={{ workspaceId: workspace.id }}
                    className="flex min-h-11 items-center justify-between gap-3 border-b border-hairline/70 py-2 text-sm hover:text-teal"
                  >
                    <span className="min-w-0 truncate">{workspace.name}</span>
                    <span className="telemetry shrink-0 text-xs text-ink-muted">
                      {workspace.company_count ?? 0} co ·{" "}
                      {formatShortDate(
                        workspace.last_activity_at ?? workspace.updated_at,
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {workspaces.data?.total === 0 ? (
              <p className="mt-3 text-sm leading-6 text-ink-secondary">
                Your first research creates a workspace called "My research".
              </p>
            ) : null}
          </section>
        </aside>
      </div>
    </section>
  );
}

function GettingStarted({
  state,
  onDismiss,
}: {
  state: OnboardingState;
  onDismiss: () => void;
}): React.JSX.Element | null {
  const reviewed = state.has_completed_run && hasReviewedDossier();
  const steps = [
    {
      title: "Research a company",
      detail: state.has_started_run
        ? "Your first report is on its way."
        : "Name a company and the decision you're making.",
      done: state.has_completed_run,
      action: state.has_started_run ? null : (
        <Link to="/research" className="text-link text-sm font-medium">
          Start
        </Link>
      ),
    },
    {
      title: "Review the evidence",
      detail: "Every claim in a dossier links to its source.",
      done: reviewed,
      action:
        state.first_completed_company_id && !reviewed ? (
          <Link
            to="/companies/$companyId"
            params={{ companyId: state.first_completed_company_id }}
            className="text-link text-sm font-medium"
          >
            Open dossier
          </Link>
        ) : null,
    },
    {
      title: "Track a company",
      detail: "Keep the companies you care about one click away.",
      done: state.has_tracked_company,
      action:
        state.first_completed_company_id && !state.has_tracked_company ? (
          <Link
            to="/companies/$companyId"
            params={{ companyId: state.first_completed_company_id }}
            className="text-link text-sm font-medium"
          >
            Track
          </Link>
        ) : null,
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;
  return (
    <section
      aria-labelledby="getting-started-title"
      className="surface-card px-5 py-4 sm:px-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="getting-started-title" className="font-serif text-xl">
            Getting started
          </h2>
          <p className="telemetry mt-0.5 text-xs text-ink-muted">
            {doneCount} of {steps.length} done
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss getting started"
          className="-mr-2 grid size-10 place-items-center rounded-[var(--radius-control)] text-ink-secondary hover:bg-subtle hover:text-ink"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <ol className="mt-3 divide-y divide-hairline">
        {steps.map((step, index) => (
          <li key={step.title} className="flex items-center gap-3 py-3">
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${step.done ? "bg-teal text-white" : "border border-hairline bg-subtle/50 text-ink-secondary"}`}
            >
              {step.done ? (
                <Check aria-hidden="true" size={14} strokeWidth={2.5} />
              ) : (
                index + 1
              )}
            </span>
            <span className="min-w-0 flex-1">
              <strong
                className={`block text-sm font-medium ${step.done ? "text-ink-secondary line-through decoration-hairline" : "text-ink"}`}
              >
                {step.title}
                <span className="sr-only">{step.done ? ", done" : ""}</span>
              </strong>
              <span className="block text-sm text-ink-secondary">
                {step.detail}
              </span>
            </span>
            {step.done ? null : step.action}
          </li>
        ))}
      </ol>
    </section>
  );
}

function AllowanceCard({ tiers }: { tiers: TierQuota[] }): React.JSX.Element {
  const labels: Record<string, string> = {
    standard: "Standard",
    upgraded: "Deeper",
  };
  return (
    <section aria-labelledby="allowance-title" className="surface-card p-4">
      <h2 id="allowance-title" className="font-serif text-lg font-medium">
        Today's allowance
      </h2>
      <ul className="mt-3 space-y-3">
        {tiers.map((tier) => {
          const used = tier.bypassed ? 0 : Math.min(tier.used, tier.limit);
          const percent = tier.limit > 0 ? (used / tier.limit) * 100 : 0;
          return (
            <li key={tier.tier}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span>{labels[tier.tier] ?? tier.tier}</span>
                <span className="telemetry text-xs text-ink-secondary">
                  {tier.bypassed
                    ? "no limit"
                    : `${tier.remaining} of ${tier.limit} left`}
                </span>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-teal"
                  style={{ width: `${tier.bypassed ? 0 : percent}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-muted">Resets daily (UTC).</p>
    </section>
  );
}
