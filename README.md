# Skylark Compass — Founder’s Field Guide

An evidence-first, read-only monday.com BI agent for Skylark Drones. Ask about pipeline, sector performance, delivery, billing, cash exposure, or a leadership update; get a live answer with its definition, freshness, coverage, and caveats.

## Why this submission stands out

Most BI chat demos turn a CSV into confident prose. Compass does the reverse: it calculates first, explains second. Every response includes an **Evidence Passport**:

- metric definitions and record coverage;
- live board row counts and fetched-at timestamp;
- missing, invalid, and unmapped-field caveats;
- a safe explanation of what the result can—and cannot—support;
- an optional leadership-ready commercial / delivery / cash brief.

No source CSV is embedded, queried, or used at runtime after board import.

## AI tools used

OpenAI Codex was used as an implementation assistant for project scaffolding, TypeScript design, test generation, and documentation review. The final architecture, metric semantics, mapping rules, and code were reviewed against the assignment constraints: live monday.com reads, read-only access, no embedded CSV data, explicit uncertainty, and a working fallback when an LLM key is unavailable. No training data, model output, token, or customer data is bundled in this repository.

## Architecture

```mermaid
flowchart LR
  F[Founder] --> UI[Compass web app]
  UI --> API[/api/analyze]
  API --> M[monday.com GraphQL\nDeals + Work Orders]
  M --> N[Runtime schema mapping\nnormalization + quality tracking]
  N --> D[Deterministic metric engine]
  D --> P[Evidence Passport\nmetrics · coverage · caveats]
  P --> L[Optional LLM narration\nverified aggregate evidence only]
  L --> UI
```

The LLM never receives a monday.com token, raw rows, customer names, item IDs, or permission to execute GraphQL. It can only narrate an already-calculated, bounded evidence bundle. The deterministic response remains fully usable without an LLM key.

## What it answers

- “How is our energy-sector pipeline looking this quarter?”
- “Where is cash at risk across active work orders?”
- “Which sectors have the largest Open pipeline and contracted delivery footprint?”
- “How complete and reliable is the current data?”
- “Draft a concise as-of leadership update.”

Ambiguous questions return a targeted clarification rather than invented analysis. For example, “revenue” asks whether the user means won-deal value, contracted work, billed value, or recorded collections.

## monday.com setup

1. Import the provided CSV files into separate **Deals** and **Work Orders** boards. Skip the all-empty leading Work Orders row during import.
2. Copy the two numeric board IDs from monday.com.
3. Create a least-privilege, read-only token with access only to these boards. Personal tokens mirror their user’s monday.com permissions; a dedicated service identity is preferred for production.
4. Set the following runtime secrets. Do not use `NEXT_PUBLIC_` for any secret.

```bash
MONDAY_API_TOKEN=...
MONDAY_DEALS_BOARD_ID=1234567890
MONDAY_WORK_ORDERS_BOARD_ID=1234567890
MONDAY_API_VERSION=2026-07

# Optional: the full deterministic answer works without these.
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4.1-mini
LLM_BASE_URL=https://api.openai.com/v1
```

Copy [.dev.vars.example](./.dev.vars.example) to `.dev.vars` for local Worker development. Never commit `.dev.vars` or an actual token.

## Local development

Requires Node.js 22.13 or later.

```bash
npm ci
npm run dev
npm run test
npm run lint
npm run build
```

`GET /api/health` returns dependency-safe service status. `GET /api/connection` reports only configuration readiness—never a token or board data.

## Public deployment

The build produces a Worker-compatible configuration at `dist/server/wrangler.json`. To publish a public Cloudflare Worker after creating a free Cloudflare account:

```bash
npx wrangler login
npx wrangler secret put MONDAY_API_TOKEN
npx wrangler secret put MONDAY_DEALS_BOARD_ID
npx wrangler secret put MONDAY_WORK_ORDERS_BOARD_ID
npx wrangler secret put OPENAI_API_KEY # optional
npm run deploy:cloudflare
```

Set `MONDAY_API_VERSION=2026-07` and optional model settings with the Worker environment-variable UI or `wrangler secret put`. After deployment, verify `/api/health`, `/api/connection`, and one live question before sharing the generated `workers.dev` URL in the application form.

To publish the repository:

```bash
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/skylark-compass.git
git push -u origin main
```

Create the GitHub repository as **Public** and add the deployed URL at the top of this README before submission.

## API contract

`POST /api/analyze`

```json
{
  "question": "How is our pipeline looking this quarter by sector?"
}
```

For a hosted demonstration without server-held secrets, the browser may send a session-only token and two numeric board IDs in the same request. They are never persisted, logged, stored in browser storage, or returned. Server-held secrets remain the recommended deployment configuration.

An answer contains `metrics`, `insights`, `caveats`, `dataQuality`, `evidence`, `provenance`, and, when requested, `leadershipUpdate`.

## Metrics and safeguards

| Term | Meaning |
| --- | --- |
| Open pipeline | Deals whose status is exactly `Open`; On Hold is explicitly separate. |
| Weighted pipeline | Open raw value multiplied only by interpretable High / Medium / Low weights (75% / 50% / 25%). |
| Contracted / billed / to-bill | Separate Work Order financial fields, presented ex-GST when the mapped source field is ex-GST. |
| Recorded collections | A distinct field; blank never means zero or collected. |
| Receivable as supplied | Not assumed to share the tax basis of another amount. |
| Sector view | Pipeline and delivery shown side-by-side and never added together. |

The supplied Deals board does not include an explicit currency field. The prototype displays pipeline as INR by a documented reporting assumption; change this in a production board profile if needed.

### Data-quality behaviour

- blanks stay `null`, not zero;
- formula errors such as `#VALUE!` are excluded and counted;
- copied header text in a field is rejected as invalid;
- only unambiguous dates are parsed;
- negative to-bill / receivable values remain visible as exceptions;
- missing or renamed columns produce an Evidence Passport flag;
- rows are never altered in monday.com.

### Cross-board integrity

The supplied data cannot support a trustworthy Deal ↔ Work Order relationship by name or lookalike customer code. Compass therefore does **not** join the boards for aggregates or attribute operational work to a deal. Commercial and operational metrics are calculated independently. A production integration should add a native monday Connect Boards relation or immutable shared Deal ID before enabling entity-level cross-board analysis.

## Challenges faced

1. **Messy source fields:** copied column headings, missing values, formula errors, negative balances, and inconsistent labels make optimistic aggregation unsafe. Compass keeps these conditions visible instead of coercing them into clean-looking totals.
2. **Ambiguous business language:** phrases such as “revenue,” “energy,” and “this week” can support several legitimate interpretations. The agent asks a focused clarification or states a documented assumption rather than guessing.
3. **Cross-board ambiguity:** similar Deal and Work Order names are not proof of a one-to-one relationship. The design deliberately prefers no join to a misleading join.
4. **Hosted-secret boundary:** monday and LLM keys must remain server-side. The application supports a non-persistent per-request demonstration token, but production deployment should use runtime secrets and a least-privilege service identity.

## Security and privacy

- Query-only GraphQL documents; there is no mutation path or arbitrary GraphQL endpoint.
- API responses are `private, no-store`; the only cache is a 60-second in-memory, token-derived board snapshot.
- API errors are classified for configuration, authentication, permission, rate-limit, and upstream failures without echoing a credential.
- A single bounded retry respects `Retry-After` on monday.com rate limits.
- The optional narrator receives aggregate facts only and falls back cleanly to deterministic wording.

## Submission checklist

1. `npm run test`, `npm run lint`, and `npm run build` pass.
2. Configure hosted runtime secrets and confirm `/api/connection` shows `environmentConnectionReady: true`.
3. Ask a live question and confirm it shows the Evidence Passport and source-row counts.
4. Confirm a leadership brief separates Commercial, Delivery, and Cash.
5. ZIP source only: exclude `node_modules`, `.dev.vars`, build output, and credentials.

See [DECISION_LOG.md](./DECISION_LOG.md) for assumptions, trade-offs, and what I would add next.
