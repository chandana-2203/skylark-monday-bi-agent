import { getLlmConfig, hasEnvironmentConnection } from "@/lib/runtime";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(
    {
      environmentConnectionReady: hasEnvironmentConnection(),
      llmNarrationReady: Boolean(getLlmConfig()),
      storage: "none",
      cache: "60-second in-memory live-data cache",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
