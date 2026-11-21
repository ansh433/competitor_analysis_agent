import type {
  ResearchStageView,
  ToolExecutionView,
} from "../components/research-progress";
import type { ResearchEventPayload } from "../proto/competitor-events";
import type { EvidenceArtifact } from "./artifact-types";

export interface ResearchViewState {
  stages: ResearchStageView[];
  tools: ToolExecutionView[];
  sources: Array<{ sourceId: string; title: string; publisher: string }>;
  streamedText: string;
  isFinished: boolean;
  error: string | null;
  evidence: EvidenceArtifact[];
  gaps: Array<{ gapId: string; question: string; reportSection: string }>;
  comparison: Record<string, unknown> | null;
  conversationId: string | null;
  researchRunId: string | null;
  isPaused: boolean;
}

export const initialResearchState: ResearchViewState = {
  stages: [],
  tools: [],
  sources: [],
  streamedText: "",
  isFinished: false,
  error: null,
  evidence: [],
  gaps: [],
  comparison: null,
  conversationId: null,
  researchRunId: null,
  isPaused: false,
};

export function applyPayload(
  state: ResearchViewState,
  payload: ResearchEventPayload,
): ResearchViewState {
  if (payload.kind === "conversation_identified")
    return { ...state, conversationId: payload.conversationId };
  if (payload.kind === "research_run_identified")
    return { ...state, researchRunId: payload.researchRunId };
  if (payload.kind === "graph_stage_started") {
    return {
      ...state,
      stages: [
        ...state.stages,
        { name: payload.stageName, detail: payload.detail, status: "active" },
      ],
    };
  }
  if (payload.kind === "graph_stage_ended") {
    return {
      ...state,
      stages: state.stages.map((stage) =>
        stage.name === payload.stageName
          ? { ...stage, detail: payload.detail, status: "complete" }
          : stage,
      ),
    };
  }
  if (payload.kind === "tool_started") {
    return {
      ...state,
      tools: [
        ...state.tools,
        {
          executionId: payload.executionId,
          name: payload.toolName,
          status: "active",
        },
      ],
    };
  }
  if (payload.kind === "tool_ended") {
    return {
      ...state,
      tools: state.tools.map((tool) =>
        tool.executionId === payload.executionId
          ? {
              ...tool,
              status: payload.success ? "complete" : "failed",
              executionTimeMs: payload.executionTimeMs,
            }
          : tool,
      ),
    };
  }
  if (payload.kind === "source_discovered") {
    return {
      ...state,
      sources: [
        ...state.sources,
        {
          sourceId: payload.sourceId,
          title: payload.title,
          publisher: payload.publisher,
        },
      ],
    };
  }
  if (payload.kind === "evidence_accepted") {
    return {
      ...state,
      evidence: [
        ...state.evidence,
        {
          id: payload.evidenceId,
          claim: payload.claim,
          source_url: payload.sourceUrl,
          confidence: payload.confidence,
        },
      ],
    };
  }
  if (payload.kind === "research_gap_found") {
    return {
      ...state,
      gaps: [
        ...state.gaps,
        {
          gapId: payload.gapId,
          question: payload.question,
          reportSection: payload.reportSection,
        },
      ],
    };
  }
  if (payload.kind === "comparison_artifact")
    return { ...state, comparison: payload.structuredResult };
  if (payload.kind === "text_chunk")
    return { ...state, streamedText: state.streamedText + payload.text };
  if (payload.kind === "final_report_artifact")
    return { ...state, streamedText: payload.reportMarkdown };
  if (payload.kind === "error")
    return {
      ...state,
      error: payload.message,
      isPaused: payload.code === "research_run_paused",
    };
  if (payload.kind === "finished") return { ...state, isFinished: true };
  return state;
}
