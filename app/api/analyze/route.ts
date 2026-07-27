import { runAnalysis } from "@/lib/agent";
import { resolveConnection } from "@/lib/runtime";
import { ConnectionInput, UserFacingError } from "@/lib/types";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 12_000;

function response(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function errorStatus(error: UserFacingError): number {
  switch (error.code) {
    case "validation": return 422;
    case "configuration": return 400;
    case "authentication": return 401;
    case "permission": return 403;
    case "rate_limit": return 429;
    default: return 502;
  }
}

function isConnectionInput(value: unknown): value is ConnectionInput {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return ["token", "dealsBoardId", "workOrdersBoardId"].every((key) => entry[key] === undefined || typeof entry[key] === "string");
}

export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) {
    return response({ error: "Request is too large." }, 413);
  }
  let payload: { question?: unknown; connection?: unknown };
  try {
    payload = (await request.json()) as { question?: unknown; connection?: unknown };
  } catch {
    return response({ error: "Send a JSON request body." }, 400);
  }
  if (typeof payload.question !== "string" || !payload.question.trim() || payload.question.length > 750) {
    return response({ error: "Ask one question between 1 and 750 characters." }, 422);
  }
  if (payload.connection !== undefined && !isConnectionInput(payload.connection)) {
    return response({ error: "Connection settings must contain text values only." }, 422);
  }
  const connection = resolveConnection(payload.connection);
  if (!connection) {
    return response({
      kind: "setup_required",
      message: "Add server-held monday credentials and board IDs, or provide a session-only token and both numeric board IDs below.",
    });
  }
  try {
    return response(await runAnalysis(payload.question.trim(), connection));
  } catch (error) {
    if (error instanceof UserFacingError) return response({ error: error.message, code: error.code }, errorStatus(error));
    return response({ error: "Analysis could not be completed. No board data was retained." }, 500);
  }
}
