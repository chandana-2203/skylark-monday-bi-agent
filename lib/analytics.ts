import {
  AgentAnswer,
  AnalysisResponse,
  BoardSnapshot,
  DataQualityNote,
  EvidenceNote,
  Metric,
} from "@/lib/types";

type Deal = {
  id: string;
  name: string;
  status: string | null;
  stage: string | null;
  sector: string | null;
  clientKey: string | null;
  createdDate: Date | null;
  closeDate: Date | null;
  tentativeCloseDate: Date | null;
  value: number | null;
  probabilityLabel: string | null;
  probability: number | null;
};

type WorkOrder = {
  id: string;
  name: string;
  customerKey: string | null;
  sector: string | null;
  executionStatus: string | null;
  startDate: Date | null;
  endDate: Date | null;
  deliveryDate: Date | null;
  contractAmount: number | null;
  billedAmount: number | null;
  collectedAmount: number | null;
  toBillAmount: number | null;
  receivableAmount: number | null;
  invoiceStatus: string | null;
  billingStatus: string | null;
};

type FieldAliases = Record<string, string[]>;
type ColumnMap = Map<string, string[]>;

const DEAL_FIELDS: FieldAliases = {
  status: ["deal status", "status"],
  stage: ["deal stage", "stage"],
  sector: ["sector/service", "sector", "industry", "service"],
  clientKey: ["client code", "client", "customer code"],
  createdDate: ["created date", "created"],
  closeDate: ["close date (a)", "close date", "actual close date"],
  tentativeCloseDate: ["tentative close date", "expected close date", "forecast close date"],
  value: ["masked deal value", "deal value", "value", "amount"],
  probabilityLabel: ["closure probability", "probability", "win probability"],
};

const WORK_ORDER_FIELDS: FieldAliases = {
  customerKey: ["customer name code", "customer code", "customer", "client code"],
  sector: ["sector", "sector/service", "industry"],
  executionStatus: ["execution status", "project status", "status"],
  startDate: ["probable start date", "start date", "planned start date"],
  endDate: ["probable end date", "end date", "planned end date"],
  deliveryDate: ["data delivery date", "delivery date"],
  contractAmount: [
    "amount in rupees (excl of gst) (masked)",
    "contract amount excl gst",
    "contract amount excluding gst",
    "contract amount incl gst",
    "contract amount including gst",
    "amount in rupees (incl of gst)",
    "contract amount",
  ],
  billedAmount: [
    "billed value in rupees (excl of gst.) (masked)",
    "billed value excl gst",
    "billed amount excl gst",
    "billed value incl gst",
    "billed amount incl gst",
    "billed value including gst",
  ],
  collectedAmount: [
    "collected amount incl gst",
    "collected amount including gst",
    "collected amount",
  ],
  toBillAmount: [
    "amount to be billed in rs. (exl. of gst) (masked)",
    "amount to be billed excl gst",
    "amount to bill excl gst",
    "amount to be billed incl gst",
    "amount to bill incl gst",
    "to bill amount",
  ],
  receivableAmount: ["amount receivable (masked)", "amount receivable", "accounts receivable", "ar amount", "receivable"],
  invoiceStatus: ["invoice status"],
  billingStatus: ["billing status", "wo status (billed)", "wo status"],
};

const PROBABILITY_WEIGHTS: Record<string, number> = {
  high: 0.75,
  medium: 0.5,
  low: 0.25,
};

class QualityTracker {
  private readonly missing = new Map<string, number>();
  private readonly invalid = new Map<string, number>();
  private readonly absentColumns = new Set<string>();

  missingValue(label: string): void {
    this.missing.set(label, (this.missing.get(label) ?? 0) + 1);
  }

  invalidValue(label: string): void {
    this.invalid.set(label, (this.invalid.get(label) ?? 0) + 1);
  }

  absentColumn(label: string): void {
    this.absentColumns.add(label);
  }

  notes(): DataQualityNote[] {
    const notes: DataQualityNote[] = [];
    for (const label of this.absentColumns) {
      notes.push({
        severity: "critical",
        title: `${label} column not found`,
        detail: "The board was read successfully, but this metric cannot be computed until the column is mapped.",
      });
    }
    for (const [label, count] of [...this.missing].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
      notes.push({
        severity: "warning",
        title: `${count} missing ${label} value${count === 1 ? "" : "s"}`,
        detail: "Missing values are excluded from calculations; they are never silently treated as zero.",
      });
    }
    for (const [label, count] of [...this.invalid].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      notes.push({
        severity: "warning",
        title: `${count} unreadable ${label} value${count === 1 ? "" : "s"}`,
        detail: "Formula errors or inconsistent values were excluded and should be reviewed in monday.com.",
      });
    }
    return notes;
  }
}

function normaliseKey(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "").trim();
}

function prettyLabel(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase()
    .replace(/\b\w/g, (character) => character.toLocaleUpperCase());
}

function createColumnMap(board: BoardSnapshot, aliases: FieldAliases, quality: QualityTracker, boardLabel: string): ColumnMap {
  const byNormalizedTitle = new Map<string, string[]>();
  for (const column of board.columns) {
    const key = normaliseKey(column.title);
    const current = byNormalizedTitle.get(key) ?? [];
    current.push(column.id);
    byNormalizedTitle.set(key, current);
  }

  const fields = new Map<string, string[]>();
  for (const [field, candidates] of Object.entries(aliases)) {
    const ids = candidates.flatMap((candidate) => byNormalizedTitle.get(normaliseKey(candidate)) ?? []);
    if (!ids.length) quality.absentColumn(`${boardLabel} ${prettyLabel(field)}`);
    fields.set(field, ids);
  }
  return fields;
}

function pickValue(item: { column_values: { id: string; text: string | null; value: string | null }[] }, ids: string[]): string | null {
  for (const id of ids) {
    const cell = item.column_values.find((value) => value.id === id);
    if (!cell) continue;
    const text = cell.text?.trim();
    if (text) return text;
    if (cell.value) {
      try {
        const parsed = JSON.parse(cell.value) as Record<string, unknown>;
        for (const candidate of [parsed.date, parsed.value, parsed.label, parsed.text]) {
          if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
          if (typeof candidate === "number") return String(candidate);
        }
      } catch {
        if (cell.value.trim()) return cell.value.trim();
      }
    }
  }
  return null;
}

function parseNumber(value: string | null, label: string, quality: QualityTracker): number | null {
  if (!value) {
    quality.missingValue(label);
    return null;
  }
  if (/^(#(value|ref|n\/a|div\/0)|n\/?a|null|undefined|-|not available)$/i.test(value.trim())) {
    quality.invalidValue(label);
    return null;
  }
  const cleaned = value.replace(/[,₹$£€\s]/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!cleaned) {
    quality.invalidValue(label);
    return null;
  }
  const parsed = Number(cleaned[0]);
  if (!Number.isFinite(parsed)) {
    quality.invalidValue(label);
    return null;
  }
  return parsed;
}

function parseDate(value: string | null, label: string, quality: QualityTracker): Date | null {
  if (!value) {
    quality.missingValue(label);
    return null;
  }
  const normalized = value.trim();
  const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/)?.[0] ?? normalized.match(/^(\d{4})\/(\d{2})\/(\d{2})/)?.[0]?.replaceAll("/", "-");
  const namedMonth = /^\d{1,2}\s+[a-z]{3,9}\s+\d{4}$/i.test(normalized) ? normalized : null;
  const parsed = iso ? new Date(`${iso}T12:00:00Z`) : namedMonth ? new Date(`${namedMonth} 12:00:00 UTC`) : new Date("invalid");
  if (Number.isNaN(parsed.valueOf())) {
    quality.invalidValue(label);
    return null;
  }
  return parsed;
}

function removeHeaderLeakage(value: string | null, headings: string[], label: string, quality: QualityTracker): string | null {
  if (value && headings.some((heading) => normaliseKey(value) === normaliseKey(heading))) {
    quality.invalidValue(label);
    return null;
  }
  return value;
}

function canonicalSector(value: string | null): string | null {
  if (!value) return null;
  const key = normaliseKey(value);
  if (!key) return null;
  if (key.includes("renewable")) return "Renewables";
  if (key.includes("powerline") || key.includes("powerline")) return "Powerline";
  if (key.includes("rail")) return "Railways";
  if (key.includes("mining")) return "Mining";
  if (key.includes("construction")) return "Construction";
  return prettyLabel(value);
}

function canonicalCustomerKey(value: string | null): string | null {
  if (!value) return null;
  const compact = value.toLocaleUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!compact) return null;
  return compact.replace(/^WO(?=[A-Z])/, "");
}

function normaliseProbability(value: string | null): number | null {
  if (!value) return null;
  const numeric = Number(value.replace("%", ""));
  if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 100) return numeric / 100;
  return PROBABILITY_WEIGHTS[normaliseKey(value)] ?? null;
}

function normalizeDeals(board: BoardSnapshot, quality: QualityTracker): Deal[] {
  const fields = createColumnMap(board, DEAL_FIELDS, quality, "Deals");
  return board.items.map((item) => {
    const probabilityLabel = removeHeaderLeakage(pickValue(item, fields.get("probabilityLabel") ?? []), ["Closure Probability", "Probability"], "deal probability", quality);
    const rawStatus = removeHeaderLeakage(pickValue(item, fields.get("status") ?? []), ["Deal Status", "Status"], "deal status", quality);
    return {
      id: item.id,
      name: item.name,
      status: rawStatus,
      stage: removeHeaderLeakage(pickValue(item, fields.get("stage") ?? []), ["Deal Stage", "Stage"], "deal stage", quality),
      sector: canonicalSector(removeHeaderLeakage(pickValue(item, fields.get("sector") ?? []), ["Sector/service", "Sector"], "deal sector", quality)),
      clientKey: canonicalCustomerKey(pickValue(item, fields.get("clientKey") ?? [])),
      createdDate: parseDate(pickValue(item, fields.get("createdDate") ?? []), "deal created date", quality),
      closeDate: parseDate(pickValue(item, fields.get("closeDate") ?? []), "actual close date", quality),
      tentativeCloseDate: parseDate(pickValue(item, fields.get("tentativeCloseDate") ?? []), "forecast close date", quality),
      value: parseNumber(pickValue(item, fields.get("value") ?? []), "deal value", quality),
      probabilityLabel,
      probability: normaliseProbability(probabilityLabel),
    };
  });
}

function normalizeWorkOrders(board: BoardSnapshot, quality: QualityTracker): WorkOrder[] {
  const fields = createColumnMap(board, WORK_ORDER_FIELDS, quality, "Work orders");
  return board.items.map((item) => ({
    id: item.id,
    name: item.name,
    customerKey: canonicalCustomerKey(pickValue(item, fields.get("customerKey") ?? [])),
    sector: canonicalSector(pickValue(item, fields.get("sector") ?? [])),
    executionStatus: pickValue(item, fields.get("executionStatus") ?? []),
    startDate: parseDate(pickValue(item, fields.get("startDate") ?? []), "work-order start date", quality),
    endDate: parseDate(pickValue(item, fields.get("endDate") ?? []), "work-order end date", quality),
    deliveryDate: parseDate(pickValue(item, fields.get("deliveryDate") ?? []), "data delivery date", quality),
    contractAmount: parseNumber(pickValue(item, fields.get("contractAmount") ?? []), "contract amount", quality),
    billedAmount: parseNumber(pickValue(item, fields.get("billedAmount") ?? []), "billed amount", quality),
    collectedAmount: parseNumber(pickValue(item, fields.get("collectedAmount") ?? []), "collected amount", quality),
    toBillAmount: parseNumber(pickValue(item, fields.get("toBillAmount") ?? []), "to-bill amount", quality),
    receivableAmount: parseNumber(pickValue(item, fields.get("receivableAmount") ?? []), "receivable amount", quality),
    invoiceStatus: pickValue(item, fields.get("invoiceStatus") ?? []),
    billingStatus: pickValue(item, fields.get("billingStatus") ?? []),
  }));
}

function sum(values: Array<number | null>): number {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

function countValued(values: Array<number | null>): number {
  return values.filter((value): value is number => value !== null).length;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    compactDisplay: "short",
  }).format(value);
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function percentage(numerator: number, denominator: number): string {
  if (!denominator) return "—";
  return `${Math.round((numerator / denominator) * 100)}%`;
}

type Period = { start: Date; end: Date; label: string };

function quarterFor(year: number, quarter: number): Period {
  const start = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
  const end = new Date(Date.UTC(year, quarter * 3, 0, 23, 59, 59));
  return { start, end, label: `Q${quarter} ${year}` };
}

function requestedPeriod(question: string, now: Date): Period | null {
  const lower = question.toLocaleLowerCase();
  const currentQuarter = Math.floor(now.getUTCMonth() / 3) + 1;
  const currentYear = now.getUTCFullYear();
  if (lower.includes("this quarter")) return quarterFor(currentYear, currentQuarter);
  if (lower.includes("next quarter")) {
    return currentQuarter === 4 ? quarterFor(currentYear + 1, 1) : quarterFor(currentYear, currentQuarter + 1);
  }
  const quarterMatch = lower.match(/q([1-4])(?:\s*(?:of)?\s*(20\d{2}))?/i);
  if (quarterMatch) return quarterFor(Number(quarterMatch[2] ?? currentYear), Number(quarterMatch[1]));
  const yearMatch = lower.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const start = new Date(Date.UTC(Number(yearMatch[1]), 0, 1));
    const end = new Date(Date.UTC(Number(yearMatch[1]), 11, 31, 23, 59, 59));
    return { start, end, label: yearMatch[1] };
  }
  return null;
}

function isOpenDeal(deal: Deal): boolean {
  return normaliseKey(deal.status ?? "") === "open";
}

function isOnHoldDeal(deal: Deal): boolean {
  return normaliseKey(deal.status ?? "") === "onhold";
}

function matchedSectors(question: string, sectors: string[]): string[] {
  const lower = normaliseKey(question);
  const exact = sectors.filter((sector) => lower.includes(normaliseKey(sector)));
  if (exact.length) return exact;
  if (/(energy|power|utility|utilities)/.test(lower)) {
    return sectors.filter((sector) => /renewable|powerline|solar|wind|utility/i.test(sector));
  }
  return [];
}

function sortedSectors(deals: Deal[], workOrders: WorkOrder[]): string[] {
  return Array.from(new Set([...deals.map((deal) => deal.sector), ...workOrders.map((workOrder) => workOrder.sector)].filter((value): value is string => Boolean(value)))).sort();
}

function pipelineAnswer(
  question: string,
  deals: Deal[],
  workOrders: WorkOrder[],
  quality: QualityTracker,
  fetchedAt: string,
  now: Date,
): AnalysisResponse {
  const period = requestedPeriod(question, now);
  if (!period) {
    return {
      kind: "clarification",
      question,
      prompt: "Which horizon should define the pipeline: this quarter, next quarter, or all active deals?",
      suggestions: ["Pipeline this quarter", "Pipeline next quarter", "All active pipeline by sector"],
    };
  }
  const sectors = sortedSectors(deals, workOrders);
  const selectedSectors = matchedSectors(question, sectors);
  const candidates = deals.filter(isOpenDeal).filter((deal) => {
    const date = deal.tentativeCloseDate ?? deal.closeDate;
    return Boolean(date && date >= period.start && date <= period.end);
  });
  const filtered = selectedSectors.length ? candidates.filter((deal) => deal.sector && selectedSectors.includes(deal.sector)) : candidates;
  const datedOpenDeals = deals.filter(isOpenDeal).filter((deal) => deal.tentativeCloseDate ?? deal.closeDate).length;
  const valuated = filtered.filter((deal) => deal.value !== null);
  const weighted = valuated.filter((deal) => deal.probability !== null);
  const rawPipeline = sum(valuated.map((deal) => deal.value));
  const weightedPipeline = sum(weighted.map((deal) => (deal.value ?? 0) * (deal.probability ?? 0)));
  const sectorLabel = selectedSectors.length ? selectedSectors.join(" + ") : "all sectors";
  const lowCoverage = filtered.length - valuated.length;
  const onHoldInPeriod = deals.filter(isOnHoldDeal).filter((deal) => {
    const date = deal.tentativeCloseDate ?? deal.closeDate;
    return Boolean(date && date >= period.start && date <= period.end);
  }).length;
  const evidence: EvidenceNote[] = [
    { board: "Deals", detail: `${filtered.length} Open deal${filtered.length === 1 ? "" : "s"} with a close date in ${period.label}; ${valuated.length} have a usable value.` },
    { board: "Deals", detail: `Forecast timing uses Tentative Close Date first, then actual Close Date when available.` },
  ];
  const caveats = [
    `${deals.filter(isOpenDeal).length - datedOpenDeals} Open deal${deals.filter(isOpenDeal).length - datedOpenDeals === 1 ? "" : "s"} lack a usable forecast/close date and are excluded from the ${period.label} view.`,
    `${lowCoverage} in-period deal${lowCoverage === 1 ? "" : "s"} lack a usable value and are excluded from currency totals.`,
    "Weighted pipeline applies configurable High/Medium/Low weights of 75% / 50% / 25%; raw pipeline remains the source-of-record total.",
    "Deal currency is displayed as INR by configured reporting assumption because the pipeline board does not expose a currency field.",
  ];
  const metrics: Metric[] = [
    { key: "raw-pipeline", label: "Raw pipeline", value: formatCurrency(rawPipeline), detail: `${valuated.length}/${filtered.length} in-period deals valued`, tone: "neutral" },
    { key: "weighted-pipeline", label: "Weighted pipeline", value: formatCurrency(weightedPipeline), detail: `${weighted.length}/${filtered.length} deals have a recognized probability`, tone: "neutral" },
    { key: "open-deals", label: "Open deals", value: formatNumber(filtered.length), detail: `${sectorLabel} · ${period.label}`, tone: "positive" },
    { key: "on-hold", label: "On hold", value: formatNumber(onHoldInPeriod), detail: `Excluded from the open-pipeline total · ${period.label}`, tone: onHoldInPeriod ? "caution" : "neutral" },
    { key: "value-coverage", label: "Value coverage", value: percentage(valuated.length, filtered.length), detail: "Only valued deals contribute to INR totals", tone: valuated.length === filtered.length ? "positive" : "caution" },
  ];
  const narrative = `For ${sectorLabel} in ${period.label}, the live board shows ${formatNumber(filtered.length)} Open in-period deal${filtered.length === 1 ? "" : "s"} worth ${formatCurrency(rawPipeline)} where value is available. The risk-adjusted view is ${formatCurrency(weightedPipeline)}, but it only covers deals with a recognized probability label. ${formatNumber(onHoldInPeriod)} On Hold deal${onHoldInPeriod === 1 ? "" : "s"} are shown separately.`;
  return {
    kind: "answer",
    question,
    headline: `${sectorLabel} pipeline · ${period.label}`,
    narrative,
    metrics,
    insights: [
      `${formatNumber(filtered.length)} Open deals are expected to close in ${period.label}; raw value is reported separately from the probability-weighted forecast.`,
      selectedSectors.length ? `Sector intent was matched to ${selectedSectors.join(" and ")} using the board’s observed sector values.` : "No sector filter was applied; the view includes every observed sector.",
      weighted.length < filtered.length ? `${filtered.length - weighted.length} in-period Open deals are not included in the weighted total because their probability cannot be interpreted safely.` : "Every in-period Open deal has an interpretable probability for the weighted view.",
    ],
    caveats,
    dataQuality: quality.notes(),
    evidence,
    provenance: { dealsRows: deals.length, workOrderRows: workOrders.length, fetchedAt, method: "deterministic" },
  };
}

function operationsAnswer(question: string, deals: Deal[], workOrders: WorkOrder[], quality: QualityTracker, fetchedAt: string): AgentAnswer {
  const contract = sum(workOrders.map((workOrder) => workOrder.contractAmount));
  const billed = sum(workOrders.map((workOrder) => workOrder.billedAmount));
  const collected = sum(workOrders.map((workOrder) => workOrder.collectedAmount));
  const toBill = sum(workOrders.map((workOrder) => workOrder.toBillAmount));
  const receivable = sum(workOrders.map((workOrder) => workOrder.receivableAmount));
  const active = workOrders.filter((workOrder) => !/(complete|closed|cancel)/i.test(workOrder.executionStatus ?? "")).length;
  const exceptions = workOrders.filter((workOrder) => (workOrder.toBillAmount ?? 0) < 0 || (workOrder.receivableAmount ?? 0) < 0).length;
  return {
    kind: "answer",
    question,
    headline: "Execution, billing & cash exposure",
    narrative: `The work-order board reports ${formatCurrency(contract)} of contracted value, ${formatCurrency(billed)} billed, and ${formatCurrency(receivable)} currently receivable where those fields are populated. ${formatNumber(active)} work orders are not marked complete or closed.`,
    metrics: [
      { key: "contracted", label: "Contracted value", value: formatCurrency(contract), detail: `${countValued(workOrders.map((workOrder) => workOrder.contractAmount))}/${workOrders.length} work orders valued · ex-GST when mapped`, tone: "neutral" },
      { key: "billed", label: "Billed value", value: formatCurrency(billed), detail: `${percentage(billed, contract)} of contracted value · ex-GST when mapped`, tone: "positive" },
      { key: "collected", label: "Recorded collections", value: formatCurrency(collected), detail: `${countValued(workOrders.map((workOrder) => workOrder.collectedAmount))}/${workOrders.length} work orders populated · separate incl-GST field`, tone: "neutral" },
      { key: "to-bill", label: "Remaining to bill", value: formatCurrency(toBill), detail: "Reported field; negative values are retained as exceptions", tone: toBill < 0 ? "critical" : "caution" },
      { key: "receivable", label: "Receivable as supplied", value: formatCurrency(receivable), detail: "Tax basis is not implied; missing is not assumed collected", tone: receivable > 0 ? "caution" : "neutral" },
    ],
    insights: [
      `${formatNumber(active)} of ${formatNumber(workOrders.length)} work orders are operationally active based on their execution status.`,
      `${formatNumber(exceptions)} work order${exceptions === 1 ? "" : "s"} have a negative to-bill or receivable amount, which may indicate adjustments, credits, or a data issue requiring review.`,
      "Pipeline and work-order financials are calculated independently. No deal-to-work-order relationship is asserted without an explicit, durable shared key.",
    ],
    caveats: [
      "Collection and billing fields are treated independently: blank collection is not treated as zero or as collected.",
      "Deal-name and lookalike customer-code joins are intentionally disabled: the supplied boards do not prove a one-to-one relationship.",
    ],
    dataQuality: quality.notes(),
    evidence: [
      { board: "Work orders", detail: `${workOrders.length} work orders were read dynamically from the selected board.` },
      { board: "Cross-board", detail: "No name or customer-code join was used. Commercial and operational measures remain separate to prevent double counting." },
    ],
    provenance: { dealsRows: deals.length, workOrderRows: workOrders.length, fetchedAt, method: "deterministic" },
  };
}

function sectorAnswer(question: string, deals: Deal[], workOrders: WorkOrder[], quality: QualityTracker, fetchedAt: string): AgentAnswer {
  const sectorRows = sortedSectors(deals, workOrders).map((sector) => {
    const sectorDeals = deals.filter((deal) => deal.sector === sector && isOpenDeal(deal));
    const sectorOrders = workOrders.filter((workOrder) => workOrder.sector === sector);
    return {
      sector,
      pipeline: sum(sectorDeals.map((deal) => deal.value)),
      valuedDeals: countValued(sectorDeals.map((deal) => deal.value)),
      deals: sectorDeals.length,
      contract: sum(sectorOrders.map((workOrder) => workOrder.contractAmount)),
      orders: sectorOrders.length,
    };
  }).sort((left, right) => right.pipeline - left.pipeline || right.contract - left.contract);
  const leader = sectorRows[0];
  return {
    kind: "answer",
    question,
    headline: "Sector portfolio snapshot",
    narrative: leader ? `${leader.sector} is the largest observed active-pipeline segment by valued deal amount (${formatCurrency(leader.pipeline)} across ${leader.valuedDeals} valued active deals). Operational scale is shown separately because pipeline and contracted work represent different business states.` : "No usable sector values were found in the selected boards.",
    metrics: sectorRows.slice(0, 4).map((row) => ({
      key: `sector-${normaliseKey(row.sector)}`,
      label: row.sector,
      value: formatCurrency(row.pipeline),
      detail: `${row.deals} active deals · ${row.orders} work orders · ${formatCurrency(row.contract)} contracted`,
      tone: "neutral",
    })),
    insights: sectorRows.slice(0, 3).map((row) => `${row.sector}: ${formatNumber(row.deals)} active deal${row.deals === 1 ? "" : "s"}; ${formatCurrency(row.contract)} of contracted work across ${row.orders} work orders.`),
    caveats: [
      "Sector comparisons use only records with a normalized sector; blanks are excluded from sector buckets.",
      "Pipeline value and contracted work are reported side-by-side, not added together, to prevent double counting across sales and execution.",
    ],
    dataQuality: quality.notes(),
    evidence: [
      { board: "Deals", detail: `${deals.length} deal records were considered for Open pipeline by sector.` },
      { board: "Work orders", detail: `${workOrders.length} work orders were considered for contracted value by sector.` },
    ],
    provenance: { dealsRows: deals.length, workOrderRows: workOrders.length, fetchedAt, method: "deterministic" },
  };
}

function dataQualityAnswer(question: string, deals: Deal[], workOrders: WorkOrder[], quality: QualityTracker, fetchedAt: string): AgentAnswer {
  const notes = quality.notes();
  return {
    kind: "answer",
    question,
    headline: "Data readiness report",
    narrative: `The agent read ${formatNumber(deals.length)} deals and ${formatNumber(workOrders.length)} work orders live. It preserves missingness, validates parseable dates and currency values, and reports caveats next to every metric rather than normalizing uncertainty away.`,
    metrics: [
      { key: "deals", label: "Deals read", value: formatNumber(deals.length), detail: "Live board rows", tone: "neutral" },
      { key: "work-orders", label: "Work orders read", value: formatNumber(workOrders.length), detail: "Live board rows", tone: "neutral" },
      { key: "quality-notes", label: "Quality flags", value: formatNumber(notes.length), detail: "Only material missing, invalid, or unmapped fields", tone: notes.some((note) => note.severity === "critical") ? "critical" : "caution" },
    ],
    insights: [
      "Blank monetary fields remain null, so totals only use records with usable values.",
      "Date and text normalization occurs at query time; the source board is never modified.",
      "The cross-board relationship is customer-level only unless a reliable composite key becomes available.",
    ],
    caveats: ["Data-quality flags reflect the rows fetched for this answer. They are not a replacement for board governance or validation at data entry."],
    dataQuality: notes,
    evidence: [{ board: "Cross-board", detail: "No CSV snapshot is bundled or queried; both board snapshots are fetched live and held only in a short-lived in-memory cache. Board metrics are not joined without an explicit key." }],
    provenance: { dealsRows: deals.length, workOrderRows: workOrders.length, fetchedAt, method: "deterministic" },
  };
}

function leadershipAnswer(question: string, deals: Deal[], workOrders: WorkOrder[], quality: QualityTracker, fetchedAt: string): AgentAnswer {
  const pipeline = sum(deals.filter(isOpenDeal).map((deal) => deal.value));
  const receivable = sum(workOrders.map((workOrder) => workOrder.receivableAmount));
  const active = workOrders.filter((workOrder) => !/(complete|closed|cancel)/i.test(workOrder.executionStatus ?? "")).length;
  const update = [
    `Commercial: Open valued pipeline is ${formatCurrency(pipeline)}; this is a raw, unweighted view and excludes deals without a usable value.`,
    `Delivery: ${formatNumber(active)} work orders are not marked complete or closed, so delivery capacity and milestone health should be reviewed against the execution board.`,
    `Cash: reported receivables total ${formatCurrency(receivable)} where populated. Prioritize exceptions or aged AR in the next finance review.`,
  ].join("\n");
  return {
    kind: "answer",
    question,
    headline: "Leadership update draft",
    narrative: "This is a concise, source-linked briefing assembled from live board data. It deliberately separates commercial pipeline, delivery execution, and cash exposure rather than presenting a blended total.",
    metrics: [
      { key: "pipeline", label: "Open raw pipeline", value: formatCurrency(pipeline), detail: "Only Open deals with usable values", tone: "neutral" },
      { key: "active-work", label: "Active work orders", value: formatNumber(active), detail: "Not marked complete or closed", tone: "caution" },
      { key: "ar", label: "Reported receivable", value: formatCurrency(receivable), detail: "Missing collection is never imputed", tone: "caution" },
    ],
    insights: ["The leadership draft is ready to paste after a quick owner review of quality flags and exceptions."],
    caveats: ["This is a decision-support draft, not a financial close. It retains missing-value and cross-board-join caveats."],
    dataQuality: quality.notes(),
    evidence: [
      { board: "Deals", detail: "Commercial position is calculated from active deals only." },
      { board: "Work orders", detail: "Delivery and cash signals are derived from the work-order board." },
    ],
    leadershipUpdate: update,
    provenance: { dealsRows: deals.length, workOrderRows: workOrders.length, fetchedAt, method: "deterministic" },
  };
}

export function analyseBoards(question: string, dealsBoard: BoardSnapshot, workOrdersBoard: BoardSnapshot, now = new Date()): AnalysisResponse {
  const cleanedQuestion = question.trim();
  if (cleanedQuestion.length < 5) {
    return {
      kind: "clarification",
      question: cleanedQuestion,
      prompt: "Ask a specific founder-level question about pipeline, sector performance, work-order execution, billing, collections, or a leadership update.",
      suggestions: ["Pipeline this quarter by sector", "Where is cash at risk?", "Draft a leadership update"],
    };
  }
  const quality = new QualityTracker();
  const deals = normalizeDeals(dealsBoard, quality);
  const workOrders = normalizeWorkOrders(workOrdersBoard, quality);
  const lower = cleanedQuestion.toLocaleLowerCase();
  const fetchedAt = [dealsBoard.fetchedAt, workOrdersBoard.fetchedAt].sort().at(-1) ?? new Date().toISOString();

  if (/\brevenue\b/.test(lower) && !/(bill|collect|invoice|won|contract)/.test(lower)) {
    return {
      kind: "clarification",
      question: cleanedQuestion,
      prompt: "Do you mean won-deal value, contracted work, billed value, or recorded collections? These are intentionally not treated as synonyms.",
      suggestions: ["Won deal value this quarter", "Billed value across work orders", "Recorded collections"],
    };
  }
  if (/(leadership|board update|exec(utive)? update|weekly update|briefing)/.test(lower)) return leadershipAnswer(cleanedQuestion, deals, workOrders, quality, fetchedAt);
  if (/(data quality|missing|complete(ness)?|reliable|coverage)/.test(lower)) return dataQualityAnswer(cleanedQuestion, deals, workOrders, quality, fetchedAt);
  if (/(pipeline|deal|sales|forecast|revenue)/.test(lower)) return pipelineAnswer(cleanedQuestion, deals, workOrders, quality, fetchedAt, now);
  if (/(operat|work order|billing|invoice|collect|receiv|cash|delivery|execution|ar\b)/.test(lower)) return operationsAnswer(cleanedQuestion, deals, workOrders, quality, fetchedAt);
  if (/(sector|industry|portfolio|renewable|mining|railway|powerline|construction)/.test(lower)) return sectorAnswer(cleanedQuestion, deals, workOrders, quality, fetchedAt);

  return {
    kind: "clarification",
    question: cleanedQuestion,
    prompt: "I can answer that once you anchor it to a business lens. Should I look at sales pipeline, sector performance, operational execution, cash exposure, or create a leadership update?",
    suggestions: ["Pipeline this quarter", "Sector portfolio performance", "Execution and cash exposure"],
  };
}
