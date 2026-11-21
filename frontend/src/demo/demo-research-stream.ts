import type { INamespace } from "protobufjs";
import protobuf from "protobufjs/light";

import {
  type ResearchStreamEvent,
  decodeResearchEvent,
} from "../proto/competitor-events";
import generatedSchema from "../proto/competitor-events.schema.json";
import { demoEvidence, demoReportMarkdown } from "./demo-report-data";

/** One scripted event: milliseconds from run start plus its wire payload. */
interface ScriptedWireEvent {
  at: number;
  wire: Record<string, unknown>;
}

const streamEventType = protobuf.Root.fromJSON(
  generatedSchema as INamespace,
).lookupType("competitor_intelligence.streaming.v1.StreamEvent");

/** Moment in the script that sits in the middle of the parallel branches. */
export const DEMO_MID_PARALLEL_AT = 6_000;

const STAGE_INDEX: Record<string, number> = {
  validate_request: 0,
  resolve_company: 1,
  create_research_plan: 2,
  research_official_sources: 3,
  research_product_and_pricing: 4,
  research_news_and_events: 5,
  discover_competitors: 6,
  normalize_evidence: 7,
  research_discovered_competitors: 8,
  build_comparison: 9,
  identify_evidence_gaps: 10,
  targeted_gap_research: 11,
  synthesize_dossier: 12,
  verify_claims_and_citations: 13,
  revise_dossier: 14,
  persist_artifacts: 15,
};

/** Build a realistic event script, mirroring the backend graph's ordering. */
function buildScript(): ScriptedWireEvent[] {
  const events: ScriptedWireEvent[] = [];
  let toolCounter = 0;
  const push = (at: number, wire: Record<string, unknown>): void => {
    events.push({ at, wire });
  };
  const stage = (name: string, start: number, end: number): void => {
    const stageIndex = STAGE_INDEX[name] ?? 0;
    push(start, {
      graphStageStarted: {
        stageName: name,
        stageIndex,
        detail: `Starting ${name}`,
      },
    });
    push(end, {
      graphStageEnded: {
        stageName: name,
        stageIndex,
        detail: `Completed ${name}`,
      },
    });
  };
  const tool = (
    name: string,
    start: number,
    end: number,
    success = true,
  ): void => {
    toolCounter += 1;
    const executionId = `${toolCounter.toString(16).padStart(8, "0")}-demo-4000-8000-000000000000`;
    push(start, {
      toolStarted: { executionId, toolName: name, argumentsJson: "{}" },
    });
    push(end, {
      toolEnded: {
        executionId,
        toolName: name,
        outputJson: "{}",
        executionTimeMs: end - start,
        success,
      },
    });
  };
  const source = (at: number, title: string, publisher: string): void => {
    push(at, {
      sourceDiscovered: {
        sourceId: `source-${at}`,
        title,
        url: `https://example.com/${at}`,
        publisher,
      },
    });
  };
  const evidence = (at: number, index: number): void => {
    const item = demoEvidence[index];
    if (!item) return;
    push(at, {
      evidenceAccepted: {
        evidenceId: item.id,
        claim: item.claim,
        sourceUrl: item.source_url,
        reason: "Supported by the retrieved source.",
        confidence: item.confidence,
      },
    });
  };

  // Setup.
  stage("validate_request", 150, 550);
  stage("resolve_company", 650, 2_950);
  tool("resolve_company_identity", 750, 2_050);
  tool("search_company_sources", 2_150, 2_850);
  stage("create_research_plan", 3_050, 3_350);

  // Parallel branches, finishing out of order.
  stage("research_official_sources", 3_450, 8_200);
  stage("research_product_and_pricing", 3_480, 9_900);
  stage("research_news_and_events", 3_510, 7_500);
  stage("discover_competitors", 3_540, 11_600);

  tool("search_company_sources", 3_600, 4_300);
  tool("search_company_sources", 3_700, 4_480);
  tool("search_company_news", 3_800, 5_020);
  tool("search_company_sources", 3_650, 4_110);
  source(4_320, "Northstar product overview", "Northstar Workspace");
  source(4_500, "Northstar plans", "Northstar Workspace");
  source(4_600, "Northstar ships decision templates", "Industry Weekly");
  tool("fetch_web_page", 4_400, 5_161);
  tool("fetch_web_page", 4_410, 5_630);
  tool("fetch_web_page", 4_420, 6_240);
  tool("fetch_web_page", 4_600, 5_310);
  tool("fetch_web_page", 4_200, 4_820, false);
  tool("fetch_web_page", 4_250, 4_960);
  evidence(5_200, 0);
  source(5_250, "Taskboard Suite vs Northstar", "Review Hub");
  tool("build_company_timeline", 5_100, 7_380);
  tool("extract_company_profile", 5_000, 6_820);
  evidence(5_700, 1);
  tool("extract_company_profile", 6_300, 8_120);
  tool("extract_product_and_pricing", 5_400, 9_830);
  tool("discover_competitors", 6_900, 11_480);
  evidence(7_450, 2);
  source(8_000, "Northstar careers", "Northstar Workspace");
  evidence(9_850, 3);

  // Analysis.
  stage("normalize_evidence", 11_700, 12_000);
  stage("research_discovered_competitors", 12_100, 16_500);
  tool("research_competitor", 12_200, 15_780);
  tool("research_competitor", 12_210, 16_410);
  source(15_800, "Taskboard Suite pricing", "Taskboard");
  evidence(16_000, 4);
  stage("build_comparison", 16_600, 18_100);
  tool("build_comparison_matrix", 16_700, 17_900);
  push(18_000, {
    comparisonArtifact: {
      comparisonId: "demo-comparison",
      structuredResultJson: JSON.stringify(demoComparison),
    },
  });
  stage("identify_evidence_gaps", 18_200, 19_200);
  tool("identify_research_gaps", 18_300, 19_080);
  tool("detect_risk_signals", 18_310, 18_870);
  push(19_100, {
    researchGapFound: {
      gapId: "gap-enterprise-pricing",
      question: "What is the negotiated enterprise pricing basis?",
      reportSection: "Pricing/business-model comparison",
    },
  });
  stage("targeted_gap_research", 19_300, 21_400);
  tool("targeted_additional_research", 19_400, 20_620);
  tool("fetch_web_page", 20_700, 21_310);
  stage("identify_evidence_gaps", 21_500, 22_300);
  tool("identify_research_gaps", 21_600, 22_190);

  // Synthesis: stream the dossier in chunks, then verify and save.
  stage("synthesize_dossier", 22_400, 25_500);
  const chunks = demoReportMarkdown.match(/[\s\S]{1,420}/g) ?? [];
  chunks.forEach((text, index) => {
    push(22_600 + Math.round((index * 2_800) / chunks.length), {
      textChunk: { text, isFinalChunk: index === chunks.length - 1 },
    });
  });
  stage("verify_claims_and_citations", 25_600, 27_200);
  tool("verify_report_claims", 25_700, 27_090);
  evidence(27_100, 5);
  stage("persist_artifacts", 27_300, 27_700);
  push(27_800, {
    finalReportArtifact: {
      researchRunId: "demo-run",
      reportMarkdown: demoReportMarkdown,
      confidenceScore: 0.82,
      coverageScore: 0.68,
    },
  });
  push(27_900, { finished: { success: true } });

  return events.sort((left, right) => left.at - right.at);
}

const demoComparison = {
  company_names: [
    "Northstar Workspace",
    "Taskboard Suite",
    "Acme Collaboration",
  ],
  rows: [
    {
      dimension: "Public entry price",
      cells: [
        {
          company_name: "Northstar Workspace",
          value: "$12 Team",
          classification: "sourced_fact",
        },
        {
          company_name: "Taskboard Suite",
          value: "$10 Starter",
          classification: "sourced_fact",
        },
        {
          company_name: "Acme Collaboration",
          value: null,
          classification: "unavailable_information",
        },
      ],
    },
    {
      dimension: "Positioning",
      cells: [
        {
          company_name: "Northstar Workspace",
          value: "Decision records for teams",
          classification: "sourced_fact",
        },
        {
          company_name: "Taskboard Suite",
          value: "General work management",
          classification: "analyst_inference",
        },
        {
          company_name: "Acme Collaboration",
          value: "Project workflows",
          classification: "sourced_fact",
        },
      ],
    },
  ],
};

let cachedScript: Array<{ at: number; base64: string }> | null = null;

/** The script, encoded once as base64 Protobuf frames like the live SSE stream. */
function encodedScript(): Array<{ at: number; base64: string }> {
  if (cachedScript) return cachedScript;
  cachedScript = buildScript().map(({ at, wire }, index) => {
    const message = streamEventType.fromObject({
      eventId: `demo-${index}`,
      timestamp: new Date(Date.UTC(2026, 11, 5, 12, 0, 0, at)).toISOString(),
      ...wire,
    });
    const bytes = streamEventType.encode(message).finish();
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return { at, base64: btoa(binary) };
  });
  return cachedScript;
}

/** Decode every scripted event up to `untilMs` through the production decoder. */
export function demoEventsUntil(untilMs: number): ResearchStreamEvent[] {
  return encodedScript()
    .filter((event) => event.at <= untilMs)
    .map((event) => decodeResearchEvent(event.base64));
}

/**
 * Replay the script in real time. Calls `onEvent` with each decoded event and
 * returns a cancel function.
 */
export function replayDemoStream(
  onEvent: (event: ResearchStreamEvent) => void,
  speed = 1,
): () => void {
  const timers = encodedScript().map(({ at, base64 }) =>
    window.setTimeout(() => onEvent(decodeResearchEvent(base64)), at / speed),
  );
  return () => {
    for (const timer of timers) window.clearTimeout(timer);
  };
}

export const DEMO_RUN_DURATION_MS = 27_900;
