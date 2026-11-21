import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Telescope } from "lucide-react";

import { apiRequest } from "../api/client";
import { EmptyState } from "../components/run-list";
import { CompanyStatusChip, formatShortDate } from "../components/status-chip";
import type { CompanySummary, TrackedCompanySummary } from "../research/types";

export function TrackedCompaniesPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const tracked = useQuery({
    queryKey: ["tracked-companies"],
    queryFn: () =>
      apiRequest<{ tracked_companies: TrackedCompanySummary[] }>(
        "/tracked-companies",
      ),
  });
  const records = tracked.data?.tracked_companies ?? [];
  const companies = useQueries({
    queries: records.map((item) => ({
      queryKey: ["company", item.company_id],
      queryFn: () =>
        apiRequest<CompanySummary>(`/companies/${item.company_id}`),
      staleTime: 30_000,
    })),
  });
  const untrack = useMutation({
    mutationFn: (companyId: string) =>
      apiRequest<void>(`/companies/${companyId}/tracking`, {
        method: "DELETE",
      }),
    onSuccess: (_, companyId) => {
      void queryClient.invalidateQueries({ queryKey: ["tracked-companies"] });
      void queryClient.invalidateQueries({ queryKey: ["company", companyId] });
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
    },
  });

  return (
    <section className="mx-auto min-w-0 max-w-5xl">
      <header>
        <h1 className="page-title">Tracked companies</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-ink-secondary">
          The companies you keep an eye on, across all workspaces. Automatic
          monitoring isn't available yet: use Refresh to run new research.
        </p>
      </header>

      <ul className="mt-8 space-y-3">
        {records.map((item, index) => {
          const companyQuery = companies[index];
          const company = companyQuery?.data;
          const title =
            company?.display_name ||
            company?.legal_name ||
            (companyQuery?.isError
              ? "Company unavailable"
              : "Loading company…");
          const run = company?.latest_run;
          const lastReport =
            run?.status === "completed" && run.completed_at
              ? `last report ${formatShortDate(run.completed_at)}`
              : null;
          const meta = [company?.domain, lastReport]
            .filter(Boolean)
            .join(" · ");
          const isRunning = company?.research_status === "in_progress";
          return (
            <li
              key={item.id}
              className="flex min-h-20 items-stretch overflow-hidden rounded-xl border border-hairline bg-surface shadow-quiet"
            >
              <Link
                to="/companies/$companyId"
                params={{ companyId: item.company_id }}
                className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 hover:bg-subtle/40 sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <strong className="min-w-0 font-serif text-xl font-medium [overflow-wrap:anywhere]">
                      {title}
                    </strong>
                    {company ? <CompanyStatusChip company={company} /> : null}
                  </span>
                  {meta ? (
                    <span className="mt-1 block truncate text-sm text-ink-secondary">
                      {meta}
                    </span>
                  ) : null}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  size={16}
                  className="hidden shrink-0 text-ink-secondary group-hover:translate-x-0.5 group-hover:text-teal sm:block"
                />
              </Link>
              {company && !isRunning ? (
                <Link
                  to="/research"
                  search={{
                    workspaceId: company.workspace_id,
                    companyId: company.id,
                    company: company.website ?? company.display_name,
                  }}
                  aria-label={`Refresh research on ${company.display_name}`}
                  className="flex shrink-0 items-center gap-1.5 border-l border-hairline px-3 text-sm font-medium text-teal hover:bg-subtle/40 sm:px-4"
                >
                  <Telescope aria-hidden="true" size={15} />
                  <span className="hidden sm:inline">Refresh</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => untrack.mutate(item.company_id)}
                disabled={untrack.isPending}
                aria-label={`Stop tracking ${company?.display_name ?? "company"}`}
                className="shrink-0 border-l border-hairline px-3 text-ink-secondary hover:bg-subtle/40 hover:text-ink sm:px-4"
              >
                <span className="text-sm">Untrack</span>
              </button>
            </li>
          );
        })}
      </ul>
      {untrack.error ? (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {untrack.error.message}
        </p>
      ) : null}
      {tracked.isLoading ? (
        <output className="block py-8 text-sm text-ink-secondary">
          Loading tracked companies…
        </output>
      ) : null}
      {tracked.isError ? (
        <div role="alert" className="py-8 text-sm text-ink-secondary">
          <p>Tracked companies could not be loaded.</p>
          <button
            type="button"
            onClick={() => void tracked.refetch()}
            disabled={tracked.isFetching}
            className="button-secondary mt-4"
          >
            {tracked.isFetching ? "Retrying…" : "Try again"}
          </button>
        </div>
      ) : null}
      {records.length === 0 && !tracked.isLoading && !tracked.isError ? (
        <EmptyState>
          Nothing tracked yet. Open a company's report and choose{" "}
          <strong className="font-medium text-ink">Track company</strong> to
          keep it here, one click away from a fresh report.{" "}
          <Link to="/reports" className="text-link">
            Browse your reports
          </Link>
          .
        </EmptyState>
      ) : null}
    </section>
  );
}
