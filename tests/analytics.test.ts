import assert from "node:assert/strict";
import test from "node:test";
import { analyseBoards } from "../lib/analytics";
import type { BoardSnapshot } from "../lib/types";

function board(id: string, name: string, columns: Array<[string, string]>, rows: Array<{ id: string; name: string; values: Record<string, string | null> }>): BoardSnapshot {
  return {
    id,
    name,
    columns: columns.map(([columnId, title]) => ({ id: columnId, title, type: "text" })),
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      column_values: columns.map(([columnId]) => ({ id: columnId, text: row.values[columnId] ?? null, value: null, type: "text" })),
    })),
    fetchedAt: "2025-07-01T09:30:00.000Z",
  };
}

const deals = board(
  "991",
  "Deals",
  [
    ["renamed-status", "Deal Status"],
    ["renamed-sector", "Sector/service"],
    ["renamed-value", "Masked Deal value"],
    ["renamed-probability", "Closure Probability"],
    ["renamed-forecast", "Tentative Close Date"],
    ["renamed-client", "Client Code"],
  ],
  [
    { id: "d-open", name: "Aurora", values: { "renamed-status": "Open", "renamed-sector": "Renewables", "renamed-value": "100000", "renamed-probability": "High", "renamed-forecast": "2025-08-12", "renamed-client": "CLIENT-1" } },
    { id: "d-hold", name: "Borealis", values: { "renamed-status": "On Hold", "renamed-sector": "Renewables", "renamed-value": "40000", "renamed-probability": "Medium", "renamed-forecast": "2025-08-13", "renamed-client": "CLIENT-1" } },
    { id: "d-header", name: "Corrupt status", values: { "renamed-status": "Deal Status", "renamed-sector": "Mining", "renamed-value": "#VALUE!", "renamed-probability": "Closure Probability", "renamed-forecast": "2025-08-14", "renamed-client": "CLIENT-2" } },
  ],
);

const workOrders = board(
  "992",
  "Work orders",
  [
    ["renamed-customer", "Customer Name Code"],
    ["renamed-sector", "Sector"],
    ["renamed-execution", "Execution Status"],
    ["renamed-contract", "Amount in Rupees (Excl of GST) (Masked)"],
    ["renamed-billed", "Billed Value in Rupees (Excl of GST.) (Masked)"],
    ["renamed-collection", "Collected Amount in Rupees (Incl of GST.) (Masked)"],
    ["renamed-to-bill", "Amount to be billed in Rs. (Exl. of GST) (Masked)"],
    ["renamed-ar", "Amount Receivable (Masked)"],
  ],
  [
    { id: "w-ambiguous", name: "Aurora", values: { "renamed-customer": "WOCLIENT_1", "renamed-sector": "Renewables", "renamed-execution": "Ongoing", "renamed-contract": "50000", "renamed-billed": "0", "renamed-collection": null, "renamed-to-bill": "50000", "renamed-ar": "0" } },
  ],
);

test("maps renamed monday column IDs dynamically and separates Open from On Hold", () => {
  const result = analyseBoards("How is renewable pipeline in Q3 2025?", deals, workOrders, new Date("2025-07-01T00:00:00Z"));
  assert.equal(result.kind, "answer");
  if (result.kind !== "answer") return;
  assert.equal(result.metrics.find((metric) => metric.key === "raw-pipeline")?.value, "₹1,00,000");
  assert.equal(result.metrics.find((metric) => metric.key === "on-hold")?.value, "1");
  assert.match(result.narrative, /Open/);
});

test("treats copied headers and formula errors as quality issues, never as pipeline", () => {
  const result = analyseBoards("Pipeline in Q3 2025", deals, workOrders, new Date("2025-07-01T00:00:00Z"));
  assert.equal(result.kind, "answer");
  if (result.kind !== "answer") return;
  assert.equal(result.metrics.find((metric) => metric.key === "open-deals")?.value, "1");
  assert.ok(result.dataQuality.some((note) => /unreadable|deal status/i.test(note.title)));
});

test("does not invent a cross-board relation from overlapping names or customer codes", () => {
  const result = analyseBoards("Where is cash at risk across work orders?", deals, workOrders, new Date("2025-07-01T00:00:00Z"));
  assert.equal(result.kind, "answer");
  if (result.kind !== "answer") return;
  assert.ok(result.evidence.some((note) => note.board === "Cross-board" && /No name or customer-code join/.test(note.detail)));
  assert.equal(result.metrics.find((metric) => metric.key === "billed")?.value, "₹0");
});

test("asks for a definition when revenue is ambiguous", () => {
  const result = analyseBoards("How is revenue this quarter?", deals, workOrders, new Date("2025-07-01T00:00:00Z"));
  assert.equal(result.kind, "clarification");
  if (result.kind !== "clarification") return;
  assert.match(result.prompt, /won-deal value, contracted work, billed value, or recorded collections/i);
});
