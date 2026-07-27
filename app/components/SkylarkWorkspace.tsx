"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import type { AnalysisResponse, ConnectionInput, DataQualityNote, Metric } from "@/lib/types";

type ConnectionStatus = {
  environmentConnectionReady: boolean;
  llmNarrationReady: boolean;
  storage: string;
  cache: string;
};

const starterQuestions = [
  "How’s our pipeline looking for energy sector this quarter?",
  "Where is cash at risk across active work orders?",
  "Show sector portfolio performance without double-counting pipeline and delivery.",
  "Draft a concise as-of leadership update.",
];

function toneClass(tone?: Metric["tone"]): string {
  if (tone === "positive") return "border-emerald-200 bg-emerald-50 text-emerald-900";
  if (tone === "caution") return "border-amber-200 bg-amber-50 text-amber-950";
  if (tone === "critical") return "border-rose-200 bg-rose-50 text-rose-950";
  return "border-stone-200 bg-white text-[#1b2b24]";
}

function qualityClass(note: DataQualityNote): string {
  if (note.severity === "critical") return "border-rose-200 bg-rose-50 text-rose-950";
  if (note.severity === "warning") return "border-amber-200 bg-amber-50 text-amber-950";
  return "border-sky-200 bg-sky-50 text-sky-950";
}

function formatFreshness(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "Live snapshot";
  return `Live as of ${date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`;
}

export function SkylarkWorkspace() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [connection, setConnection] = useState<ConnectionInput>({ token: "", dealsBoardId: "", workOrdersBoardId: "" });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void fetch("/api/connection", { cache: "no-store" })
      .then(async (response) => response.ok ? (response.json() as Promise<ConnectionStatus>) : null)
      .then((status) => setConnectionStatus(status))
      .catch(() => setConnectionStatus(null));
  }, []);

  const hasSessionDetails = useMemo(
    () => Boolean(connection.token?.trim() && connection.dealsBoardId?.trim() && connection.workOrdersBoardId?.trim()),
    [connection],
  );
  const environmentReady = connectionStatus?.environmentConnectionReady ?? false;

  async function submitQuestion(nextQuestion?: string): Promise<void> {
    const text = (nextQuestion ?? question).trim();
    if (!text || isLoading) return;
    setQuestion(text);
    setError(null);
    setCopied(false);
    setIsLoading(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ question: text, connection: hasSessionDetails ? connection : undefined }),
      });
      const body = (await response.json()) as AnalysisResponse & { error?: string };
      if (!response.ok || body.error) {
        throw new Error(body.error ?? "The live analysis could not be completed.");
      }
      setResult(body);
      if (body.kind === "setup_required") setSettingsOpen(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The live analysis could not be completed.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submitQuestion();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void submitQuestion();
    }
  }

  async function copyLeadershipUpdate(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f6f2] text-[#18241f]">
      <div className="mx-auto max-w-[1440px] px-5 py-5 sm:px-8 lg:px-12 lg:py-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d6ded7] pb-5">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-[#123b2a] text-lg font-black text-[#dfff70] shadow-[0_9px_24px_rgba(18,59,42,0.18)]">S</div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#5b7767]">Skylark Intelligence</p>
              <h1 className="text-lg font-semibold tracking-[-0.02em]">Compass <span className="font-normal text-[#607167]">— founder’s decision workspace</span></h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-[#b9d4bf] bg-[#edf7eb] px-3 py-1.5 text-xs font-bold text-[#27613a] sm:inline-flex">Read-only by design</span>
            <button type="button" onClick={() => setSettingsOpen(true)} className="rounded-xl border border-[#c7d3ca] bg-white px-3.5 py-2 text-sm font-semibold text-[#284838] transition hover:border-[#71937c] hover:bg-[#f7fbf5]">
              Connection settings
            </button>
          </div>
        </header>

        <section className="grid gap-7 py-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:py-12">
          <div className="min-w-0">
            <div className="max-w-4xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#c5d8cb] bg-white px-3 py-1.5 text-xs font-semibold text-[#426653]">
                <span className={`size-2 rounded-full ${environmentReady || hasSessionDetails ? "bg-[#8bcf49] shadow-[0_0_0_4px_rgba(139,207,73,0.14)]" : "bg-[#e7b344]"}`} />
                {environmentReady ? "Server-held monday connection ready" : hasSessionDetails ? "Session connection ready to use" : "Connect two boards to begin"}
              </div>
              <h2 className="max-w-3xl text-4xl font-semibold leading-[1.02] tracking-[-0.047em] text-[#122a1d] sm:text-5xl">
                The number is never the whole answer.
              </h2>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-[#57675f]">
                Compass reads your pipeline and work-order boards live, computes the decision-critical metrics deterministically, and makes uncertainty visible before it becomes a bad call.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-8 overflow-hidden rounded-[1.8rem] border border-[#cbd7ce] bg-white shadow-[0_18px_60px_rgba(26,62,43,0.10)]">
              <div className="flex items-center justify-between border-b border-[#e0e7e1] px-5 py-3.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#557462]">
                  <span className="grid size-5 place-items-center rounded-md bg-[#e6f5d6] text-[10px] text-[#356140]">✦</span>
                  Ask Compass
                </div>
                <span className="text-xs text-[#76877d]">No board data is stored in the browser</span>
              </div>
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="How’s our pipeline looking for energy sector this quarter?"
                className="min-h-32 w-full resize-y border-0 px-5 py-5 text-lg leading-7 text-[#173424] outline-none placeholder:text-[#97a59c]"
                aria-label="Founder-level business question"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e0e7e1] bg-[#fbfcfa] px-4 py-3">
                <p className="text-xs leading-5 text-[#718178]">Try pipeline, sector performance, execution, billing, cash exposure, or a leadership update. Press Ctrl/⌘ + Enter to run.</p>
                <button disabled={isLoading || !question.trim()} className="rounded-xl bg-[#123b2a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0b2c1e] disabled:cursor-not-allowed disabled:bg-[#91a49a]" type="submit">
                  {isLoading ? "Reading live boards…" : "Analyze live data →"}
                </button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap gap-2">
              {starterQuestions.map((starterQuestion) => (
                <button key={starterQuestion} onClick={() => void submitQuestion(starterQuestion)} disabled={isLoading} className="rounded-full border border-[#cbd7ce] bg-[#f9fbf8] px-3.5 py-2 text-left text-sm text-[#385946] transition hover:border-[#87a990] hover:bg-[#ecf5e8] disabled:opacity-50" type="button">
                  {starterQuestion}
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950">
                <p className="font-bold">Live analysis paused</p>
                <p className="mt-1 leading-6">{error}</p>
              </div>
            )}

            {result?.kind === "setup_required" && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
                <p className="font-bold">Connect the two monday boards first</p>
                <p className="mt-1 leading-6">{result.message}</p>
                <button onClick={() => setSettingsOpen(true)} className="mt-3 rounded-lg bg-[#5d4312] px-3 py-2 text-sm font-bold text-white" type="button">Open connection settings</button>
              </div>
            )}

            {result?.kind === "clarification" && (
              <section className="mt-6 rounded-[1.5rem] border border-[#bfd5c5] bg-[#edf7eb] p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#477054]">Compass needs one decision detail</p>
                <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{result.prompt}</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {result.suggestions.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => void submitQuestion(suggestion)} className="rounded-full border border-[#9abda3] bg-white px-3.5 py-2 text-sm font-semibold text-[#2d573a] transition hover:bg-[#f9fff6]">
                      {suggestion}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {result?.kind === "answer" && (
              <section className="mt-7 space-y-5">
                <div className="rounded-[1.7rem] bg-[#123b2a] p-6 text-white shadow-[0_18px_50px_rgba(18,59,42,0.18)] sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#b6dd92]">Decision answer</p>
                      <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">{result.headline}</h3>
                    </div>
                    <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#ddf1d0]">{formatFreshness(result.provenance.fetchedAt)}</span>
                  </div>
                  <p className="mt-5 max-w-3xl text-[15px] leading-7 text-[#d7e2db]">{result.narrative}</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {result.metrics.map((metric) => (
                    <article key={metric.key} className={`rounded-2xl border p-4 ${toneClass(metric.tone)}`}>
                      <p className="text-xs font-bold uppercase tracking-[0.12em] opacity-65">{metric.label}</p>
                      <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{metric.value}</p>
                      <p className="mt-2 text-xs leading-5 opacity-75">{metric.detail}</p>
                    </article>
                  ))}
                </div>

                <div className="grid gap-5 xl:grid-cols-[1.12fr_0.88fr]">
                  <article className="rounded-[1.5rem] border border-[#d5ded6] bg-white p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#52705e]">What this means</p>
                        <h4 className="mt-1 text-lg font-semibold">Signals to act on</h4>
                      </div>
                      <span className="rounded-full bg-[#eaf4e5] px-3 py-1 text-xs font-semibold text-[#416749]">{result.provenance.method === "llm-narrated" ? "AI-narrated from verified facts" : "Deterministic evidence"}</span>
                    </div>
                    <ul className="mt-5 space-y-3">
                      {result.insights.map((insight) => <li key={insight} className="flex gap-3 text-sm leading-6 text-[#3e5146]"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#7fad59]" />{insight}</li>)}
                    </ul>
                  </article>

                  <article className="rounded-[1.5rem] border border-[#e5d6aa] bg-[#fffdf3] p-5 sm:p-6">
                    <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#886c27]">What could change this conclusion?</p>
                    <ul className="mt-4 space-y-3">
                      {result.caveats.map((caveat) => <li key={caveat} className="flex gap-3 text-sm leading-6 text-[#66552b]"><span className="mt-1.5 text-base">↗</span>{caveat}</li>)}
                    </ul>
                  </article>
                </div>

                {result.leadershipUpdate && (
                  <article className="rounded-[1.5rem] border border-[#c8d9e8] bg-[#f3f9ff] p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#466b8b]">Leadership-ready draft</p>
                        <h4 className="mt-1 text-lg font-semibold text-[#1f405c]">A concise weekly narrative, grounded in this answer</h4>
                      </div>
                      <button type="button" onClick={() => void copyLeadershipUpdate(result.leadershipUpdate ?? "")} className="rounded-lg border border-[#afc9dc] bg-white px-3 py-2 text-sm font-bold text-[#285675]">{copied ? "Copied" : "Copy update"}</button>
                    </div>
                    <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-7 text-[#2b506d]">{result.leadershipUpdate}</pre>
                  </article>
                )}

                <section className="rounded-[1.5rem] border border-[#d5ded6] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#52705e]">Decision Ledger</p>
                      <h4 className="mt-1 text-lg font-semibold">Evidence, coverage, and quality—not opaque chat</h4>
                    </div>
                    <span className="text-xs font-medium text-[#65776c]">{result.provenance.dealsRows} deals · {result.provenance.workOrderRows} work orders read</span>
                  </div>
                  <div className="mt-5 grid gap-3 lg:grid-cols-2">
                    {result.evidence.map((item) => (
                      <div key={`${item.board}-${item.detail}`} className="rounded-xl border border-[#e0e8e1] bg-[#fbfcfb] p-3.5">
                        <p className="text-xs font-bold uppercase tracking-[0.11em] text-[#54705d]">{item.board}</p>
                        <p className="mt-1 text-sm leading-6 text-[#405148]">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                  {result.dataQuality.length > 0 ? (
                    <div className="mt-5 space-y-2">
                      {result.dataQuality.map((note) => (
                        <div key={`${note.title}-${note.detail}`} className={`rounded-xl border px-3.5 py-3 ${qualityClass(note)}`}>
                          <p className="text-sm font-bold">{note.title}</p>
                          <p className="mt-1 text-xs leading-5 opacity-85">{note.detail}</p>
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-5 rounded-xl bg-[#f3f8f2] px-3.5 py-3 text-sm text-[#42624b]">No material missing, invalid, or unmapped fields were encountered in the calculations used for this answer.</p>}
                </section>
              </section>
            )}
          </div>

          <aside className="space-y-4 lg:pt-10">
            <section className="rounded-[1.7rem] border border-[#cbd8cf] bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#52705e]">SignalLedger</p>
              <h3 className="mt-2 text-xl font-semibold tracking-[-0.025em]">A data passport for every decision</h3>
              <div className="mt-5 space-y-4 text-sm leading-6 text-[#576860]">
                <div className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#e5f3d9] text-xs font-bold text-[#3f7940]">1</span><p><strong className="text-[#273f31]">Live pull.</strong> Static GraphQL queries read each selected board at answer time.</p></div>
                <div className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#e5f3d9] text-xs font-bold text-[#3f7940]">2</span><p><strong className="text-[#273f31]">Safe maths.</strong> Metrics are calculated outside the LLM, with nulls kept distinct from zero.</p></div>
                <div className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#e5f3d9] text-xs font-bold text-[#3f7940]">3</span><p><strong className="text-[#273f31]">Visible uncertainty.</strong> Coverage, caveats, and schema gaps ship with the answer.</p></div>
              </div>
            </section>
            <section className="rounded-[1.7rem] bg-[#123b2a] p-5 text-white">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#b6dd92]">Connection posture</p>
              <div className="mt-4 space-y-3 text-sm leading-6 text-[#d2ded6]">
                <p><span className="font-bold text-white">monday:</span> {environmentReady ? "server secret configured" : hasSessionDetails ? "session token ready" : "not configured"}</p>
                <p><span className="font-bold text-white">AI narration:</span> {connectionStatus?.llmNarrationReady ? "configured, facts-only" : "deterministic answer still available"}</p>
                <p><span className="font-bold text-white">Retention:</span> {connectionStatus?.storage ?? "no raw board storage"}</p>
              </div>
              <button onClick={() => setSettingsOpen(true)} className="mt-5 w-full rounded-xl bg-[#dfff70] px-3 py-2.5 text-sm font-bold text-[#143b2a] transition hover:bg-[#eeffab]" type="button">Configure connection</button>
            </section>
          </aside>
        </section>
      </div>

      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#102219]/45 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label="Connection settings">
          <div className="w-full max-w-xl rounded-[1.8rem] bg-white p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#52705e]">Live connection</p>
                <h2 className="mt-1 text-2xl font-semibold tracking-[-0.03em]">Connect your two read-only boards</h2>
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="grid size-9 place-items-center rounded-full bg-[#eff3ef] text-lg text-[#385145]">×</button>
            </div>
            <div className="mt-5 rounded-2xl border border-[#cde0d0] bg-[#f1faef] p-4 text-sm leading-6 text-[#315d3a]">
              <p className="font-bold">Recommended: server-held secrets</p>
              <p className="mt-1">Set <code>MONDAY_API_TOKEN</code>, <code>MONDAY_DEALS_BOARD_ID</code>, and <code>MONDAY_WORK_ORDERS_BOARD_ID</code> in the hosting environment. They never reach the browser.</p>
            </div>
            <div className="mt-5 grid gap-4">
              <label className="block text-sm font-semibold text-[#31483a]">Session-only monday API token <span className="font-normal text-[#718278]">(optional if server secret is configured)</span>
                <input value={connection.token ?? ""} onChange={(event) => setConnection((current) => ({ ...current, token: event.target.value }))} type="password" autoComplete="off" placeholder="Stored only for this request; never saved" className="mt-1.5 w-full rounded-xl border border-[#c9d5cc] px-3.5 py-3 text-sm outline-none transition focus:border-[#527c61] focus:ring-4 focus:ring-[#dceedd]" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-[#31483a]">Deals board ID
                  <input value={connection.dealsBoardId ?? ""} onChange={(event) => setConnection((current) => ({ ...current, dealsBoardId: event.target.value }))} inputMode="numeric" placeholder="e.g. 1234567890" className="mt-1.5 w-full rounded-xl border border-[#c9d5cc] px-3.5 py-3 text-sm outline-none transition focus:border-[#527c61] focus:ring-4 focus:ring-[#dceedd]" />
                </label>
                <label className="block text-sm font-semibold text-[#31483a]">Work orders board ID
                  <input value={connection.workOrdersBoardId ?? ""} onChange={(event) => setConnection((current) => ({ ...current, workOrdersBoardId: event.target.value }))} inputMode="numeric" placeholder="e.g. 1234567890" className="mt-1.5 w-full rounded-xl border border-[#c9d5cc] px-3.5 py-3 text-sm outline-none transition focus:border-[#527c61] focus:ring-4 focus:ring-[#dceedd]" />
                </label>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-sm text-xs leading-5 text-[#708177]">Compass uses only static, read-only GraphQL queries. It does not store this token, mutate boards, or allow an LLM to issue API calls.</p>
              <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-xl bg-[#123b2a] px-4 py-2.5 text-sm font-bold text-white">Save locally for this session</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
