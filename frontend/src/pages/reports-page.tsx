import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { EmptyState, RunRow } from "../components/run-list";
import { useResearchRuns } from "../research/queries";
import type { ResearchRunStatus } from "../research/types";

const PAGE_SIZE = 20;

const filters: Array<{
  label: string;
  statuses: ResearchRunStatus[] | undefined;
}> = [
  { label: "All", statuses: undefined },
  { label: "Ready", statuses: ["completed"] },
  { label: "In progress", statuses: ["pending", "running", "paused"] },
  { label: "Failed", statuses: ["failed"] },
];

/** Every research run the user has started, newest first. */
export function ReportsPage(): React.JSX.Element {
  const [filterIndex, setFilterIndex] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filter = filters[filterIndex] ?? filters[0];
  const runs = useResearchRuns({ status: filter?.statuses, limit });
  const items = runs.data?.research_runs ?? [];
  const total = runs.data?.total ?? 0;

  return (
    <section className="mx-auto max-w-5xl">
      <header>
        <h1 className="page-title">Reports</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-ink-secondary">
          Every research run, across all workspaces.
        </p>
      </header>

      <fieldset className="mt-6 flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-subtle/70 p-1 text-sm sm:inline-flex">
        <legend className="sr-only">Filter reports</legend>
        {filters.map((item, index) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setFilterIndex(index);
              setLimit(PAGE_SIZE);
            }}
            aria-pressed={filterIndex === index}
            className={`min-h-9 rounded-[6px] px-3 font-medium ${filterIndex === index ? "bg-surface text-ink shadow-quiet" : "text-ink-secondary hover:text-ink"}`}
          >
            {item.label}
          </button>
        ))}
      </fieldset>

      <ul className="mt-5 space-y-3">
        {items.map((run) => (
          <RunRow key={run.id} run={run} />
        ))}
      </ul>
      {runs.isLoading ? (
        <p className="py-6 text-sm text-ink-secondary">Loading reports…</p>
      ) : null}
      {runs.isError ? (
        <p role="alert" className="py-6 text-sm text-red-800">
          Reports could not be loaded.
        </p>
      ) : null}
      {runs.data && items.length === 0 ? (
        <EmptyState>
          {filterIndex === 0 ? (
            <>
              No research yet.{" "}
              <Link to="/research" className="text-link">
                Research your first company
              </Link>
              .
            </>
          ) : (
            "Nothing here right now."
          )}
        </EmptyState>
      ) : null}
      {items.length < total ? (
        <button
          type="button"
          onClick={() => setLimit((current) => current + PAGE_SIZE)}
          disabled={runs.isFetching}
          className="button-secondary mt-5"
        >
          {runs.isFetching ? "Loading…" : `Show more (${total - items.length})`}
        </button>
      ) : null}
    </section>
  );
}
