import { getLlmConfig, hasEnvironmentConnection } from "@/lib/runtime";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(
    {
      status: "ok",
      service: "skylark-compass",
      mondayConfigured: hasEnvironmentConnection(),
      narrationConfigured: Boolean(getLlmConfig()),
      posture: "read-only, stateless, no raw-board persistence",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
