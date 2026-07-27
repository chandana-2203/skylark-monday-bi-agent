import {
  BoardSnapshot,
  MondayColumn,
  MondayItem,
  UserFacingError,
} from "@/lib/types";

const MONDAY_API_URL = "https://api.monday.com/v2";
const PAGE_SIZE = 500;
const CACHE_TTL_MS = 60_000;

const BOARD_PAGE_QUERY = `
  query ReadBoard($boardId: ID!) {
    boards(ids: [$boardId]) {
      id
      name
      columns { id title type settings_str }
      items_page(limit: ${PAGE_SIZE}) {
        cursor
        items { id name column_values { id text value type } }
      }
    }
  }
`;

const NEXT_PAGE_QUERY = `
  query ReadNextBoardPage($cursor: String!) {
    next_items_page(cursor: $cursor, limit: ${PAGE_SIZE}) {
      cursor
      items { id name column_values { id text value type } }
    }
  }
`;

interface MondayError {
  message?: string;
  extensions?: { code?: string };
}

interface Page {
  cursor?: string | null;
  items: MondayItem[];
}

interface BoardQueryResponse {
  boards?: Array<{
    id: string;
    name: string;
    columns: MondayColumn[];
    items_page: Page;
  }>;
}

interface NextPageResponse {
  next_items_page: Page;
}

interface CacheEntry {
  expiresAt: number;
  snapshot: BoardSnapshot;
}

const boardCache = new Map<string, CacheEntry>();

function normaliseBoardId(boardId: string): string {
  const trimmed = boardId.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new UserFacingError("Board IDs must be numeric monday.com board IDs.", "validation");
  }
  return trimmed;
}

async function cacheKey(token: string, boardId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${token}:${boardId}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toUserFacingError(status: number, errors?: MondayError[]): UserFacingError {
  const message = errors?.map((error) => error.message).filter(Boolean).join(" ") || "monday.com did not return a usable response.";
  if (status === 401) return new UserFacingError("monday.com rejected the API token. Check the token and try again.", "authentication");
  if (status === 403) return new UserFacingError("The token does not have permission to read one of the selected boards.", "permission");
  if (status === 429) return new UserFacingError("monday.com is rate limiting this request. Wait a moment, then retry.", "rate_limit");
  return new UserFacingError(`monday.com request failed: ${message}`, "upstream");
}

async function requestMonday<T>(
  token: string,
  query: string,
  variables: Record<string, string>,
  apiVersion?: string,
): Promise<T> {
  let response: Response;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(MONDAY_API_URL, {
        method: "POST",
        headers: {
          Authorization: token,
          "Content-Type": "application/json",
          ...(apiVersion ? { "API-Version": apiVersion } : {}),
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch {
      throw new UserFacingError("Could not reach monday.com. Check the network connection and retry.", "upstream");
    }
    if (response.status !== 429 || attempt === 1) break;
    const headerSeconds = Number(response.headers.get("retry-after"));
    const delay = Number.isFinite(headerSeconds) && headerSeconds > 0 ? Math.min(headerSeconds * 1_000, 3_000) : 750;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  let body: { data?: T; errors?: MondayError[] };
  try {
    body = (await response.json()) as { data?: T; errors?: MondayError[] };
  } catch {
    throw new UserFacingError("monday.com returned an unreadable response.", "upstream");
  }

  if (!response.ok || body.errors?.length || !body.data) {
    throw toUserFacingError(response.status, body.errors);
  }

  return body.data;
}

export async function fetchBoardSnapshot(
  token: string,
  rawBoardId: string,
  apiVersion?: string,
): Promise<BoardSnapshot> {
  const boardId = normaliseBoardId(rawBoardId);
  const key = await cacheKey(token, boardId);
  const cached = boardCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.snapshot;

  const first = await requestMonday<BoardQueryResponse>(token, BOARD_PAGE_QUERY, { boardId }, apiVersion);
  const board = first.boards?.[0];
  if (!board) {
    throw new UserFacingError(`No readable board was found for ID ${boardId}.`, "validation");
  }

  const items = [...(board.items_page.items ?? [])];
  let cursor = board.items_page.cursor;
  while (cursor) {
    const next = await requestMonday<NextPageResponse>(token, NEXT_PAGE_QUERY, { cursor }, apiVersion);
    items.push(...(next.next_items_page.items ?? []));
    cursor = next.next_items_page.cursor;
  }

  const snapshot: BoardSnapshot = {
    id: board.id,
    name: board.name,
    columns: board.columns,
    items,
    fetchedAt: new Date().toISOString(),
  };
  boardCache.set(key, { snapshot, expiresAt: Date.now() + CACHE_TTL_MS });
  return snapshot;
}

export function forgetCachedBoards(): void {
  for (const [key, entry] of boardCache) {
    if (entry.expiresAt <= Date.now()) boardCache.delete(key);
  }
}
