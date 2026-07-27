# Decision Log — Skylark Compass

**Goal:** a hosted, read-only founder BI agent that answers from live monday.com Deals and Work Orders boards without hiding uncertainty. The product principle is simple: concise answers are useful only when their evidence is visible.

## Decisions and trade-offs

| Decision | Chosen approach | Trade-off and safeguard |
| --- | --- | --- |
| Live source of truth | Each answer reads the configured boards via monday.com GraphQL, discovers column metadata, and cursor-paginates items. A 60-second in-memory cache reduces repeat calls. | Results can be at most 60 seconds behind the board; freshness and row counts appear in every Evidence Passport. No CSV snapshot is authoritative after import. |
| Schema mapping | Columns are matched at runtime through a declarative alias/type layer; no CSV position or monday column ID is hard-coded. | Initial board-ID setup is required. A missing mapping blocks the affected metric and becomes a visible flag rather than a guess. |
| Quality before polish | Missing, invalid, and excluded values remain distinct. Blank is not zero; `#VALUE!` is invalid; negatives are retained; unambiguous dates only are parsed. | Some totals have lower coverage. The app tells the user exactly what was excluded instead of claiming false precision. |
| No unsafe joins | Deals and Work Orders are calculated independently unless an explicit immutable relationship exists. Name matching and lookalike codes are disabled for attribution. | Fewer joined insights, but no many-to-many double count or fictional deal-to-work-order story. Add a monday Connect Boards relation / shared ID before enabling joins. |
| Deterministic first | Intent gates, filters, arithmetic, coverage, and caveats are TypeScript. The optional LLM can only narrate a bounded, aggregate evidence bundle. | Less open-ended than generic chat, but questions outside the supported metric catalog return a clarification rather than a hallucination. |
| Leadership updates | A leadership draft separates Commercial (Open pipeline), Delivery (execution / billing), and Cash (collections / receivable). “As-of” means current snapshot, not a week-over-week claim. | It is conservative by design; an owner should review exceptions before sending. |
| Secrets and access | monday tokens are server-held Worker secrets in deployment. The demo accepts a per-request token only as a non-persistent fallback. All queries are static and read-only. | A personal token inherits its owner’s access, so production should use a least-privilege service identity or OAuth. |
| Stateless delivery | Cloudflare Worker-compatible vinext app; no raw board data, credentials, or conversation history are stored. | Trends and aging are deliberately deferred until daily snapshots and access controls exist. |

## Interpretation contract

- **Open pipeline:** exact `Open` deal status only. `On Hold` is reported separately.
- **Weighted pipeline:** a separate forecast using High / Medium / Low weights of 75% / 50% / 25% only where probability is interpretable.
- **Revenue:** is ambiguous and triggers a clarification between won-deal value, contracted work, billed value, and recorded collections.
- **Sector:** normalized values; blanks remain excluded coverage.
- **Money:** the supplied deal board has no currency field, so pipeline displays INR as a documented reporting assumption. Work Order tax basis is preserved in metric labels.

## Leadership update interpretation

The optional feature is a paste-ready **as-of executive brief**, not a generic summary. It provides three sourced statements: commercial position, delivery workload, and cash exposure. It does not fabricate week-over-week movement because the assignment data is a current-state board, not a dated history.

## What I would do with more time

1. Add a mapping-admin wizard with type confirmation, schema hash / drift alerts, and explicit metadata profile persistence.
2. Add a native Deal ID or Connect Boards relation plus relationship-quality dashboard.
3. Persist daily scrubbed snapshots for real trends, aging, and leadership comparison.
4. Add OAuth/service-identity isolation, role-aware access, audit events, and per-user rate limits.
5. Extend deterministic metrics for custom fiscal calendars, currency configuration, and unit-aware quantity analysis.

## Known source-data conditions

The provided sources include a leading empty Work Orders row, copied header-like Deal cells, `#VALUE!` financial content, missing fields, negative balances, mixed quantity units, and no reliable entity-level cross-board key. The app surfaces these as business context; it does not silently repair the source.
