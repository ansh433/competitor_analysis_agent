import type { EvidenceArtifact } from "../../research/artifact-types";
import type { RunStatus } from "../../research/research-activity-model";
import { ComparisonMatrixView } from "../comparison-matrix";
import { DossierReport } from "../dossier-report";

interface ResearchOutputProps {
  status: RunStatus;
  streamedText: string;
  evidence: EvidenceArtifact[];
  sourceCount: number;
  gapCount: number;
  comparison: Record<string, unknown> | null;
  conversationId: string | null;
}

const statusLabel: Record<RunStatus, string> = {
  idle: "Waiting",
  running: "In progress",
  completed: "Complete",
  paused: "Paused",
  failed: "Stopped",
};

/** Live report card with run telemetry surfaced in its header. */
export function ResearchOutput({
  status,
  streamedText,
  evidence,
  sourceCount,
  gapCount,
  comparison,
  conversationId,
}: ResearchOutputProps): React.JSX.Element {
  return (
    <>
      <section
        aria-label="Research output"
        className="surface-card min-w-0 overflow-hidden"
      >
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline px-4 py-3 sm:px-5">
          <h2 className="font-serif text-xl leading-tight">Research output</h2>
          <output className="telemetry text-xs text-ink-muted">
            {statusLabel[status]}
          </output>
          <ul
            aria-label="Run telemetry"
            className="flex w-full flex-wrap gap-1.5 sm:ml-auto sm:w-auto"
          >
            <TelemetryPill value={sourceCount} unit="sources" />
            <TelemetryPill value={evidence.length} unit="evidence" />
            <TelemetryPill
              value={gapCount}
              unit={gapCount === 1 ? "open gap" : "open gaps"}
              isWarning={gapCount > 0}
            />
          </ul>
        </header>
        <div className="min-h-40 p-4 leading-7 sm:p-6">
          {streamedText ? (
            <DossierReport
              markdown={streamedText}
              evidence={evidence}
              conversationId={conversationId ?? undefined}
              label="Live report"
            />
          ) : (
            <p className="text-sm text-ink-secondary">
              {status === "idle"
                ? "Start a run to see the report here."
                : "The first verified findings will appear here."}
            </p>
          )}
        </div>
      </section>
      {comparison ? (
        <div className="min-w-0">
          <h2 className="mb-4 font-serif text-2xl text-ink">
            Comparison artifact
          </h2>
          <ComparisonMatrixView comparison={comparison} />
        </div>
      ) : null}
    </>
  );
}

function TelemetryPill({
  value,
  unit,
  isWarning = false,
}: {
  value: number;
  unit: string;
  isWarning?: boolean;
}): React.JSX.Element {
  return (
    <li
      className={`telemetry inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] ${isWarning ? "border-[var(--inference-border)] bg-[var(--inference-bg)] text-[var(--inference-text)]" : "border-hairline bg-subtle/45 text-ink-secondary"}`}
    >
      <span className="font-semibold text-ink">{value}</span> {unit}
    </li>
  );
}
