import type { EvidenceArtifact } from "../research/artifact-types";
import type { RunStatus } from "../research/research-activity-model";
import { ResearchActivityPanel } from "./research/research-activity-panel";
import { ResearchOutput } from "./research/research-output";

export interface ResearchStageView {
  name: string;
  detail: string;
  status: "active" | "complete";
}

export interface ToolExecutionView {
  executionId: string;
  name: string;
  status: "active" | "complete" | "failed";
  executionTimeMs?: number;
}

interface ResearchProgressProps {
  status: RunStatus;
  startedAt: number | null;
  stages: ResearchStageView[];
  tools: ToolExecutionView[];
  sources: Array<{ sourceId: string; title: string; publisher: string }>;
  streamedText: string;
  evidence: EvidenceArtifact[];
  gaps: Array<{ gapId: string; question: string; reportSection: string }>;
  comparison: Record<string, unknown> | null;
  conversationId: string | null;
}

/** Activity panel and live output for one research run. */
export function ResearchProgress({
  status,
  startedAt,
  stages,
  tools,
  sources,
  streamedText,
  evidence,
  gaps,
  comparison,
  conversationId,
}: ResearchProgressProps): React.JSX.Element {
  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <ResearchActivityPanel
        stages={stages}
        tools={tools}
        status={status}
        startedAt={startedAt}
      />
      <ResearchOutput
        status={status}
        streamedText={streamedText}
        evidence={evidence}
        sourceCount={sources.length}
        gapCount={gaps.length}
        comparison={comparison}
        conversationId={conversationId}
      />
    </div>
  );
}
