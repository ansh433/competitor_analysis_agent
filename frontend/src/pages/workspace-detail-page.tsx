import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowRight, Telescope } from "lucide-react";
import { type FormEvent, useState } from "react";

import { apiRequest } from "../api/client";
import { EmptyState } from "../components/run-list";
import { CompanyStatusChip, formatShortDate } from "../components/status-chip";
import type { CompanySummary, WorkspaceSummary } from "../research/types";
import { pluralize } from "./workspaces-page";

export function WorkspaceDetailPage(): React.JSX.Element {
  const { workspaceId } = useParams({ strict: false }) as {
    workspaceId: string;
  };
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [companyInput, setCompanyInput] = useState("");
  const workspace = useQuery({
    queryKey: ["workspace", workspaceId],
    queryFn: () => apiRequest<WorkspaceSummary>(`/workspaces/${workspaceId}`),
  });
  const companies = useQuery({
    queryKey: ["companies", workspaceId],
    queryFn: () =>
      apiRequest<{ companies: CompanySummary[]; total: number }>(
        `/workspaces/${workspaceId}/companies`,
      ),
    refetchInterval: (query) =>
      query.state.data?.companies.some(
        (company) => company.research_status === "in_progress",
      )
        ? 5_000
        : false,
  });
  const addCompany = useMutation({
    mutationFn: (value: string) =>
      apiRequest<CompanySummary>(`/workspaces/${workspaceId}/companies`, {
        method: "POST",
        body: JSON.stringify(companyRequestFromInput(value)),
      }),
    onSuccess: () => {
      setCompanyInput("");
      void queryClient.invalidateQueries({
        queryKey: ["companies", workspaceId],
      });
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  function handleResearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void navigate({
      to: "/research",
      search: { workspaceId, company: companyInput.trim() },
    });
  }

  const all = companies.data?.companies ?? [];
  const discovered = all.filter(
    (company) =>
      (company.competitor_of?.length ?? 0) > 0 && !company.latest_run,
  );
  const primary = all.filter((company) => !discovered.includes(company));

  return (
    <section className="mx-auto max-w-5xl">
      <Link to="/workspaces" className="text-link text-sm">
        All workspaces
      </Link>
      <h1 className="page-title mt-5 break-words">
        {workspace.data?.name ?? "Workspace"}
      </h1>
      {workspace.data?.description ? (
        <p className="mt-3 max-w-2xl break-words text-sm leading-6 text-ink-secondary">
          {workspace.data.description}
        </p>
      ) : null}
      {workspace.data ? (
        <p className="telemetry mt-2 text-xs text-ink-muted">
          {pluralize(workspace.data.company_count ?? 0, "company", "companies")}{" "}
          · {pluralize(workspace.data.run_count ?? 0, "report", "reports")}
        </p>
      ) : null}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="your-companies-title">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <h2 id="your-companies-title" className="section-title">
                Your companies
              </h2>
              <span className="telemetry text-sm text-ink-secondary">
                {companies.isLoading ? "—" : primary.length}
              </span>
            </div>
            <ul className="mt-3 space-y-3">
              {companies.isLoading ? (
                <li className="py-6 text-sm text-ink-secondary">
                  Loading companies…
                </li>
              ) : null}
              {primary.map((company) => (
                <CompanyRow
                  key={company.id}
                  company={company}
                  workspaceId={workspaceId}
                />
              ))}
            </ul>
            {companies.data && primary.length === 0 ? (
              <EmptyState>
                No companies yet. Research one to see its competitors, pricing,
                and the evidence behind them.
              </EmptyState>
            ) : null}
          </section>

          {discovered.length > 0 ? (
            <section aria-labelledby="discovered-title">
              <div className="border-b border-hairline pb-3">
                <h2 id="discovered-title" className="section-title">
                  Discovered competitors
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Found while researching your companies. Not researched yet.
                </p>
              </div>
              <ul className="mt-3 space-y-3">
                {discovered.map((company) => (
                  <CompanyRow
                    key={company.id}
                    company={company}
                    workspaceId={workspaceId}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <form
          onSubmit={handleResearch}
          aria-labelledby="research-company-title"
          className="surface-card min-w-0 rounded-[var(--radius-card-lg)] p-5 sm:p-6"
        >
          <h2 id="research-company-title" className="section-title">
            Research a company
          </h2>
          <label className="mt-6 block text-sm font-medium">
            Company name or website
            <input
              name="company"
              required
              minLength={2}
              value={companyInput}
              onChange={(event) => setCompanyInput(event.target.value)}
              className="form-input"
              placeholder="Example: linear.app"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          {addCompany.error ? (
            <p role="alert" className="mt-3 text-sm text-red-800">
              {addCompany.error.message}
            </p>
          ) : null}
          <button type="submit" className="button-primary mt-6 w-full">
            <Telescope aria-hidden="true" size={16} /> Research
          </button>
          <button
            type="button"
            onClick={() => addCompany.mutate(companyInput)}
            disabled={addCompany.isPending || companyInput.trim().length < 2}
            className="button-secondary mt-2 w-full"
          >
            {addCompany.isPending ? "Adding…" : "Add without researching"}
          </button>
        </form>
      </div>
    </section>
  );
}

function CompanyRow({
  company,
  workspaceId,
}: {
  company: CompanySummary;
  workspaceId: string;
}): React.JSX.Element {
  const run = company.latest_run;
  const isRunning = company.research_status === "in_progress";
  const meta = [
    company.domain,
    run?.completed_at && run.status === "completed"
      ? `researched ${formatShortDate(run.completed_at)}`
      : null,
    company.competitor_of?.length
      ? `competitor of ${company.competitor_of.map((item) => item.display_name).join(", ")}`
      : null,
  ].filter(Boolean);
  return (
    <li className="flex min-h-20 items-stretch overflow-hidden rounded-xl border border-hairline bg-surface shadow-quiet">
      <Link
        to="/companies/$companyId"
        params={{ companyId: company.id }}
        className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 hover:bg-subtle/40 sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <strong className="min-w-0 truncate font-serif text-xl font-medium leading-tight">
              {company.display_name}
            </strong>
            <CompanyStatusChip company={company} />
          </span>
          {meta.length > 0 ? (
            <span className="mt-1 block truncate text-sm text-ink-secondary">
              {meta.join(" · ")}
            </span>
          ) : null}
        </span>
        <ArrowRight
          aria-hidden="true"
          size={16}
          className="hidden shrink-0 text-ink-secondary group-hover:translate-x-0.5 group-hover:text-teal sm:block"
        />
      </Link>
      {isRunning ? null : (
        <Link
          to="/research"
          search={{
            workspaceId,
            companyId: company.id,
            company: company.website ?? company.display_name,
          }}
          aria-label={`${run ? "Refresh research on" : "Research"} ${company.display_name}`}
          className="flex shrink-0 items-center gap-1.5 border-l border-hairline px-3 text-sm font-medium text-teal hover:bg-subtle/40 sm:px-4"
        >
          <Telescope aria-hidden="true" size={15} />
          <span className="hidden sm:inline">
            {run ? "Refresh" : "Research"}
          </span>
        </Link>
      )}
    </li>
  );
}

/** `linear.app` → website + name from the domain; anything else is a name. */
function companyRequestFromInput(value: string): {
  display_name: string;
  website?: string;
} {
  const text = value.trim();
  const looksLikeDomain =
    !/\s/.test(text) && /^([a-z]+:\/\/)?[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(text);
  if (!looksLikeDomain) return { display_name: text };
  const website = text.includes("://") ? text : `https://${text}`;
  const host = new URL(website).hostname.replace(/^www\./, "");
  const label = host.split(".")[0] ?? host;
  return {
    display_name: label.charAt(0).toUpperCase() + label.slice(1),
    website,
  };
}
