import { env } from "cloudflare:workers";
import { ConnectionInput, ResolvedConnection } from "@/lib/types";

type WorkerEnvironment = Record<string, unknown>;

function readEnvironment(name: string): string | undefined {
  const value = (env as unknown as WorkerEnvironment)[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function clean(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function resolveConnection(input?: ConnectionInput): ResolvedConnection | null {
  const environmentToken = readEnvironment("MONDAY_API_TOKEN");
  const environmentDealsBoardId = readEnvironment("MONDAY_DEALS_BOARD_ID");
  const environmentWorkOrdersBoardId = readEnvironment("MONDAY_WORK_ORDERS_BOARD_ID");
  const token = environmentToken ?? clean(input?.token);
  const dealsBoardId = environmentDealsBoardId ?? clean(input?.dealsBoardId);
  const workOrdersBoardId = environmentWorkOrdersBoardId ?? clean(input?.workOrdersBoardId);
  if (!token || !dealsBoardId || !workOrdersBoardId) return null;
  return {
    token,
    dealsBoardId,
    workOrdersBoardId,
    apiVersion: readEnvironment("MONDAY_API_VERSION") ?? "2026-07",
    source: environmentToken ? "environment" : "session",
  };
}

export function hasEnvironmentConnection(): boolean {
  return Boolean(
    readEnvironment("MONDAY_API_TOKEN") &&
    readEnvironment("MONDAY_DEALS_BOARD_ID") &&
    readEnvironment("MONDAY_WORK_ORDERS_BOARD_ID"),
  );
}

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function getLlmConfig(): LlmConfig | null {
  const apiKey = readEnvironment("OPENAI_API_KEY") ?? readEnvironment("LLM_API_KEY");
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: readEnvironment("LLM_BASE_URL") ?? "https://api.openai.com/v1",
    model: readEnvironment("OPENAI_MODEL") ?? readEnvironment("LLM_MODEL") ?? "gpt-4.1-mini",
  };
}
