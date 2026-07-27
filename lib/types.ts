export type BoardRole = "deals" | "workOrders";

export interface MondayColumn {
  id: string;
  title: string;
  type: string;
  settings_str?: string | null;
}

export interface MondayColumnValue {
  id: string;
  text: string | null;
  value: string | null;
  type: string;
}

export interface MondayItem {
  id: string;
  name: string;
  column_values: MondayColumnValue[];
}

export interface BoardSnapshot {
  id: string;
  name: string;
  columns: MondayColumn[];
  items: MondayItem[];
  fetchedAt: string;
}

export interface ConnectionInput {
  token?: string;
  dealsBoardId?: string;
  workOrdersBoardId?: string;
}

export interface ResolvedConnection {
  token: string;
  dealsBoardId: string;
  workOrdersBoardId: string;
  apiVersion?: string;
  source: "environment" | "session";
}

export interface Metric {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone?: "positive" | "neutral" | "caution" | "critical";
}

export interface EvidenceNote {
  board: "Deals" | "Work orders" | "Cross-board";
  detail: string;
}

export interface DataQualityNote {
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
}

export interface AgentAnswer {
  kind: "answer";
  question: string;
  headline: string;
  narrative: string;
  metrics: Metric[];
  insights: string[];
  caveats: string[];
  dataQuality: DataQualityNote[];
  evidence: EvidenceNote[];
  leadershipUpdate?: string;
  provenance: {
    dealsRows: number;
    workOrderRows: number;
    fetchedAt: string;
    method: "deterministic" | "llm-narrated";
  };
}

export interface Clarification {
  kind: "clarification";
  question: string;
  prompt: string;
  suggestions: string[];
}

export interface SetupRequired {
  kind: "setup_required";
  message: string;
}

export type AnalysisResponse = AgentAnswer | Clarification | SetupRequired;

export class UserFacingError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "configuration"
      | "authentication"
      | "permission"
      | "rate_limit"
      | "upstream"
      | "validation"
  ) {
    super(message);
    this.name = "UserFacingError";
  }
}
