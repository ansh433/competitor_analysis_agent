import { ArrowRight } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";

import type { TierQuota } from "../../quotas/use-quota";
import type { WorkspaceSummary } from "../../research/types";

export const MODEL_TIER_LABELS: Record<string, string> = {
  standard: "Standard research",
  upgraded: "Upgraded model",
};

const DEPTH_LABELS: Record<string, string> = {
  standard: "Standard",
  upgraded: "Deeper (upgraded model)",
};

/** Select value meaning "create a workspace with the name typed below". */
export const NEW_WORKSPACE_VALUE = "__new__";
export const DEFAULT_WORKSPACE_NAME = "My research";

export const OBJECTIVE_SUGGESTIONS = [
  {
    label: "Pricing vs. competitors",
    text: "Compare pricing and packaging against the main competitors to inform our own pricing decision.",
  },
  {
    label: "Market entry",
    text: "Assess differentiation, target customers, and pricing to decide whether to enter this market.",
  },
  {
    label: "Who competes with them?",
    text: "Identify the direct and indirect competitors and substitutes, and how each one positions itself.",
  },
  {
    label: "Investment screen",
    text: "Summarize the product, business model, recent events, and key risks for an investment screen.",
  },
] as const;

export interface ResearchBriefDefaults {
  company: string;
  objective: string;
  workspaceId: string;
  modelTier: string;
}

interface ResearchBriefFormProps {
  workspaces: WorkspaceSummary[];
  defaults: ResearchBriefDefaults;
  isDisabled: boolean;
  isSubmitDisabled: boolean;
  isRunning: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Daily allowance per tier; shown next to each depth option. */
  quotaTiers?: TierQuota[];
  /** A specific company chosen elsewhere; sent as `companyId` while the name is unchanged. */
  lockedCompany?: { id: string; name: string } | null;
  onCompanyChange?: (value: string) => void;
  /** Rendered under the company field, e.g. "Already in your workspace". */
  companyHint?: ReactNode;
}

/**
 * The research brief. Field names are the submission contract:
 * `company`, `objective`, `workspaceId` (or `newWorkspaceName`), `modelTier`,
 * and `companyId` when a specific company was chosen.
 */
export function ResearchBriefForm({
  workspaces,
  defaults,
  isDisabled,
  isSubmitDisabled,
  isRunning,
  onSubmit,
  quotaTiers,
  lockedCompany,
  onCompanyChange,
  companyHint,
}: ResearchBriefFormProps): React.JSX.Element {
  const [company, setCompany] = useState(defaults.company);
  const [objective, setObjective] = useState(defaults.objective);
  const [workspaceId, setWorkspaceId] = useState(defaults.workspaceId);
  const isLocked = Boolean(lockedCompany && company === lockedCompany.name);

  return (
    <form
      id="research-brief-form"
      onSubmit={onSubmit}
      aria-label="Research brief"
      className="surface-card space-y-6 p-5 sm:p-7"
    >
      <div>
        <label className="block text-sm font-medium">
          Company name or website
          <input
            name="company"
            required
            minLength={2}
            className="form-input"
            value={company}
            onChange={(event) => {
              setCompany(event.target.value);
              onCompanyChange?.(event.target.value);
            }}
            placeholder="Example: Linear or linear.app"
            disabled={isDisabled}
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        {isLocked && lockedCompany ? (
          <input type="hidden" name="companyId" value={lockedCompany.id} />
        ) : null}
        {companyHint ? <div className="mt-2">{companyHint}</div> : null}
      </div>

      <div>
        <label
          className="block text-sm font-medium"
          htmlFor="research-objective"
        >
          What decision is this research for?
        </label>
        <fieldset className="mt-2 flex flex-wrap gap-2">
          <legend className="sr-only">Objective suggestions</legend>
          {OBJECTIVE_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion.label}
              type="button"
              disabled={isDisabled}
              onClick={() => setObjective(suggestion.text)}
              aria-pressed={objective === suggestion.text}
              className={`min-h-9 rounded-full border px-3 ${objective === suggestion.text ? "border-[var(--fact-border)] bg-[var(--fact-bg)] text-[var(--fact-text)]" : "border-hairline bg-surface text-ink-secondary hover:border-[var(--line-strong)] hover:text-ink"}`}
            >
              <span className="text-xs font-medium">{suggestion.label}</span>
            </button>
          ))}
        </fieldset>
        <textarea
          id="research-objective"
          name="objective"
          required
          minLength={10}
          className="form-input min-h-28 resize-y"
          value={objective}
          onChange={(event) => setObjective(event.target.value)}
          placeholder="Or describe it in your own words, e.g. assess differentiation and pricing for a market-entry decision."
          disabled={isDisabled}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="block text-sm font-medium">
            Save to
            <select
              name="workspaceId"
              className="form-input"
              disabled={isDisabled || isLocked}
              value={isLocked ? "" : workspaceId}
              onChange={(event) => setWorkspaceId(event.target.value)}
            >
              {isLocked ? (
                <option value="">The company's workspace</option>
              ) : null}
              {!isLocked && workspaces.length === 0 ? (
                <option value="">
                  {DEFAULT_WORKSPACE_NAME} (created for you)
                </option>
              ) : null}
              {!isLocked
                ? workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </option>
                  ))
                : null}
              {!isLocked ? (
                <option value={NEW_WORKSPACE_VALUE}>+ New workspace…</option>
              ) : null}
            </select>
          </label>
          {workspaceId === NEW_WORKSPACE_VALUE && !isLocked ? (
            <label className="mt-3 block text-sm font-medium">
              New workspace name
              <input
                name="newWorkspaceName"
                required
                maxLength={255}
                className="form-input"
                placeholder="Example: Project management market"
                disabled={isDisabled}
              />
            </label>
          ) : null}
          <p className="mt-2 text-xs leading-5 text-ink-muted">
            Workspaces group the companies and reports for one project.
          </p>
        </div>
        <label className="block min-w-0 text-sm font-medium">
          Depth
          <select
            name="modelTier"
            className="form-input"
            disabled={isDisabled}
            defaultValue={defaults.modelTier}
          >
            {Object.keys(MODEL_TIER_LABELS).map((tier) => {
              const quota = quotaTiers?.find((item) => item.tier === tier);
              const isExhausted = quota
                ? !quota.bypassed && quota.remaining <= 0
                : false;
              return (
                <option key={tier} value={tier} disabled={isExhausted}>
                  {DEPTH_LABELS[tier] ?? tier}
                  {quota ? ` · ${describeAllowance(quota)}` : ""}
                </option>
              );
            })}
          </select>
        </label>
      </div>
      <div className="border-t border-hairline pt-6">
        <button
          type="submit"
          disabled={isSubmitDisabled}
          className="button-primary min-h-12 w-full px-5 sm:w-auto"
        >
          {isRunning ? "Researching…" : "Begin research"}{" "}
          <ArrowRight aria-hidden="true" size={18} />
        </button>
      </div>
    </form>
  );
}

function describeAllowance(quota: TierQuota): string {
  if (quota.bypassed) return "no daily limit";
  if (quota.remaining <= 0) return "none left today";
  return `${quota.remaining} of ${quota.limit} left today`;
}
