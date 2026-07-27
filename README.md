# 🚀 Skylark Compass — Founder's Decision Workspace

![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare)
![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript)
![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4.1-412991?style=for-the-badge&logo=openai)

An AI-powered business intelligence agent that answers founder-level questions by reading live data from **monday.com** boards (Work Orders + Deals), reconciling messy real-world data, and returning evidence-backed, deterministic insights — with optional GPT narration on top.

Built as a technical assignment for **Skylark Drones**.

---

## 📋 Problem Statement

Founders and executives need fast, accurate answers across multiple data sources — without manually pulling boards, cleaning inconsistent formats, or stitching together ad-hoc analysis every time a question comes up. Skylark Compass automates that loop: it connects directly to monday.com, understands a founder's natural-language question, computes the answer from live board data, and shows its work.

---

## 🔗 Live Demo

**App:** https://skylark-compass.22cse095.workers.dev/

## 📦 Repository

https://github.com/chandana-2203/skylark-monday-bi-agent

---

## 🏗️ Architecture

```mermaid
flowchart TD
    A[Founder] --> B[Next.js UI]
    B --> C["/api/analyze"]
    C --> D[monday.com GraphQL]
    D --> E[Schema Mapping]
    E --> F[Metric Engine]
    F --> G[Evidence Passport]
    G --> H{OpenAI?}
    H -->|Yes| I[AI Narration]
    H -->|No| J[Deterministic Output]
    I --> K[Dashboard]
    J --> K
```

## 🔄 Data Flow

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant API
    participant Monday
    participant Engine
    participant GPT

    User->>UI: Ask Question
    UI->>API: POST /api/analyze
    API->>Monday: Read Boards
    Monday-->>API: Live Data
    API->>Engine: Validate & Compute
    Engine-->>API: Metrics
    API->>GPT: Aggregate Facts (Optional)
    GPT-->>API: Narrative
    API-->>UI: Final Answer
```

**Why this shape:** monday.com stays the single source of truth (read-only, queried live — no CSVs are ever hardcoded). The Metric Engine computes deterministic numbers first and attaches an "Evidence Passport" (the exact records/fields used); GPT is only ever layered on top to narrate those already-verified facts, never to invent them. This keeps every answer auditable even when the underlying data is incomplete or messy.

---

## ✨ Features

- 🔌 Live monday.com analytics — no cached or hardcoded CSVs, boards are queried dynamically
- 🧾 Evidence-first BI — every answer is traceable back to the source records used
- 🧹 Resilient to messy data — handles nulls, inconsistent dates, and naming variance across boards
- 💬 Conversational interface — ask founder-level questions in plain language
- 📊 Cross-board queries — reasons across Work Orders and Deals together
- ☁️ Cloudflare Workers — fast, globally deployed serverless runtime
- ⚛️ Next.js + React + TypeScript — modern, type-safe full-stack app
- 🤖 Optional GPT summaries — deterministic output by default, narration on top when enabled
- 🔐 Runtime secrets — no credentials committed to source
- 👁️ Read-only access — the agent never writes back to monday.com

---

## ⚙️ Setup & Configuration

### Prerequisites

- Node.js 18+
- A monday.com account with API access
- (Optional) An OpenAI API key, if you want AI-narrated summaries

### 1. monday.com Configuration

1. In monday.com, create two boards (or import the provided CSVs as separate boards):
   - **Deals** — sales pipeline data
   - **Work Orders** — project execution data
2. Set column types to reasonably match the source data (status, date, numeric, text, etc.).
3. Generate a personal API token: **Avatar → Admin → API** (or **Profile → Developers**).
4. Note the **board IDs** for both boards (visible in each board's URL).

### 2. Environment Variables

Create a `.env` file (see `.dev.vars.example`) with:

```env
MONDAY_API_TOKEN=
MONDAY_DEALS_BOARD_ID=
MONDAY_WORK_ORDERS_BOARD_ID=
MONDAY_API_VERSION=2026-07
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
LLM_BASE_URL=https://api.openai.com/v1
```

> `OPENAI_API_KEY` is optional — omit it to run in fully deterministic mode (no LLM narration).

### 3. Install & Run Locally

```bash
npm install
npm run dev
```

### 4. Deploy to Cloudflare Workers

```bash
npm install
npm run build
npm run deploy:cloudflare
```

Remember to set the same environment variables as Cloudflare Worker secrets (e.g. via `wrangler secret put`) before deploying.

---

## 📁 Repository Structure

```
.
├── app/            # Next.js app (UI + API routes)
├── lib/            # Schema mapping, metric engine, evidence passport logic
├── worker/         # Cloudflare Worker entry point
├── public/         # Static assets
├── tests/          # Test suite
├── DECISION_LOG.md # Assumptions, trade-offs, and interpretation notes
└── README.md
```

---

## 📄 Decision Log

Key assumptions, trade-offs, what I'd do differently with more time, and how I interpreted "leadership updates" are documented in [`DECISION_LOG.md`](./DECISION_LOG.md).

---

## 👤 Author

**Chandana T S**
Computer Science Undergraduate, B.N.M. Institute of Technology

- GitHub: [@chandana-2203](https://github.com/chandana-2203)
- Portfolio: [v0-ai-engineering-portfolio-kohl.vercel.app](https://v0-ai-engineering-portfolio-kohl.vercel.app/)

---

<p align="center">
Built with ☁️ Cloudflare Workers, ⚛️ Next.js, and 🤖 GPT-4.1 — as a technical assignment for <b>Skylark Drones</b>.
</p>
