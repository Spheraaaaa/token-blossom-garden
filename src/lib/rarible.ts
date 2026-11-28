// Rarible Protocol API client (https://api.rarible.org/v0.1/openapi.yaml).
//
// Requests go to the same-origin /api/rarible proxy — the Vite dev server locally,
// nginx in production — which adds the X-API-KEY header. The key stays on the server
// and is never part of the browser bundle.

const API_BASE = "/api/rarible";

export type LeaderboardPeriod = "H1" | "H6" | "D1" | "D7" | "D30";
export type LeaderboardSort = "VOLUME" | "FLOOR" | "FLOOR_CHANGE" | "SALES" | "OWNERS";
export type SortDirection = "ASC" | "DESC";

export interface Price {
  value: number;
  currency: string;
  valueUsd?: number;
}

export interface LeaderboardCollection {
  /** Union id, e.g. "ETHEREUM:0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d" */
  id: string;
  sales: number;
  volume?: Price;
  floorChangePercent?: number;
  floorHistory: number[];
  owners?: number;
  floor?: Price;
  topOffer?: Price;
}

export interface CollectionInfo {
  id: string;
  name?: string;
  imageUrl?: string;
}

export class RaribleApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RaribleApiError";
  }

  /**
   * The proxy is missing, or its API key is absent, malformed or not allowed for this
   * site (Rarible answers all three with code UNAUTHORIZED): retrying won't help
   * until the configuration is fixed.
   */
  get isConfigurationError() {
    return (
      this.code === "PROXY_UNAVAILABLE" ||
      this.code === "UNAUTHORIZED" ||
      this.status === 401 ||
      this.status === 403
    );
  }

  /** The key's plan has no requests left; nothing loads until the quota resets */
  get isQuotaExceeded() {
    return this.code === "QUOTA_EXCEEDED";
  }
}

// Rarible limits a key twice over:
//  - per second: this project's key gets one request per second with no burst
//    (x-ratelimit-replenish-rate: 1, x-ratelimit-burst-capacity: 1);
//  - in total: once the plan's quota is used up every request fails with
//    429 "Request limit reached" until the quota resets.
// So every call goes through one queue that sends a single request at a time, spaced to
// the rate the API reports, and stops calling altogether while the quota is exhausted.
const DEFAULT_REQUEST_INTERVAL_MS = 1100;
const REQUEST_INTERVAL_MARGIN_MS = 100;
const MAX_RATE_LIMIT_RETRIES = 3;
const QUOTA_COOLDOWN_MS = 60 * 1000;

const queue: Array<() => Promise<void>> = [];
let isDraining = false;
let requestIntervalMs = DEFAULT_REQUEST_INTERVAL_MS;
let nextRequestAt = 0;
let quotaExceededUntil = 0;

const quotaError = () =>
  new RaribleApiError(429, "QUOTA_EXCEEDED", "The Rarible API key has reached its request limit");

// Only the per-second limiter sends these headers; a used-up quota does not
const isPerSecondLimit = (response: Response) =>
  response.status === 429 && response.headers.has("x-ratelimit-remaining");

const drainQueue = async () => {
  if (isDraining) return;
  isDraining = true;
  while (queue.length > 0) {
    await queue.shift()!();
  }
  isDraining = false;
};

const abortError = (signal: AbortSignal) => signal.reason ?? new DOMException("Aborted", "AbortError");

const send = async (path: string, signal?: AbortSignal): Promise<Response> => {
  for (let attempt = 0; ; attempt++) {
    // The row may have left the screen while its request was waiting for its turn
    if (signal?.aborted) throw abortError(signal);
    const wait = nextRequestAt - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (signal?.aborted) throw abortError(signal);

    const sentAt = Date.now();
    const response = await fetch(`${API_BASE}${path}`, {
      signal,
      headers: { Accept: "application/json" },
    });

    // A higher plan allows more requests per second: follow what the API reports
    const ratePerSecond = Number(response.headers.get("x-ratelimit-replenish-rate"));
    if (ratePerSecond > 0) requestIntervalMs = 1000 / ratePerSecond + REQUEST_INTERVAL_MARGIN_MS;

    // Answers from the nginx cache spend no API quota, so the next request can go at once
    if (response.headers.get("x-cache-status") !== "HIT") {
      nextRequestAt = sentAt + requestIntervalMs;
    }

    // Another visitor may have used this second's allowance: wait for the next one
    if (isPerSecondLimit(response) && attempt < MAX_RATE_LIMIT_RETRIES) continue;
    return response;
  }
};

interface RequestOptions {
  signal?: AbortSignal;
  /** Jump ahead of the queued name lookups: the table itself must not wait behind them */
  urgent?: boolean;
}

const request = <T>(path: string, { signal, urgent }: RequestOptions = {}): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const job = async () => {
      try {
        // Requests sent now would only fail and, on some plans, count against the quota
        if (Date.now() < quotaExceededUntil) throw quotaError();

        const response = await send(path, signal);

        if (response.status === 429) {
          if (isPerSecondLimit(response)) {
            throw new RaribleApiError(429, "RATE_LIMITED", "Rarible API is busy, try again in a moment");
          }
          quotaExceededUntil = Date.now() + QUOTA_COOLDOWN_MS;
          throw quotaError();
        }

        // A host without the proxy answers with the single-page app's index.html instead of JSON
        if (!response.headers.get("content-type")?.includes("json")) {
          throw new RaribleApiError(response.status, "PROXY_UNAVAILABLE", "Rarible API proxy is not available");
        }

        const body = await response.json();
        if (!response.ok) {
          throw new RaribleApiError(response.status, body?.code ?? "UNKNOWN", body?.message ?? response.statusText);
        }
        resolve(body as T);
      } catch (error) {
        reject(error);
      }
    };

    if (urgent) queue.unshift(job);
    else queue.push(job);
    void drainQueue();
  });

// The API documents amounts as numbers, but big decimals may arrive as strings
const toNumber = (value: unknown): number | undefined => {
  const parsed = typeof value === "string" && value !== "" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : undefined;
};

interface RawPrice {
  currency?: string;
  value?: number | string;
  valueUsd?: number | string;
}

// The native coin arrives as "<BLOCKCHAIN>:0x0000…0000"; other tokens come as a bare
// contract address with no symbol, so they get no label rather than a wrong one
const NATIVE_SYMBOLS: Record<string, string> = { ETHEREUM: "ETH" };

const toCurrencySymbol = (currency = "") => {
  const [blockchain, address] = currency.split(":");
  if (address === undefined) return currency;
  return /^0x0+$/.test(address) ? NATIVE_SYMBOLS[blockchain] ?? "" : "";
};

const toPrice = (raw?: RawPrice | null): Price | undefined => {
  const value = toNumber(raw?.value);
  if (value === undefined) return undefined;
  return { value, currency: toCurrencySymbol(raw?.currency), valueUsd: toNumber(raw?.valueUsd) };
};

interface RawLeaderboardItem {
  id: string;
  sales?: number | string;
  volume?: RawPrice;
  floorChangePercent?: number | string;
  floorHistory?: { values?: Array<number | string> };
  globalStats?: {
    owners?: number | string;
    floor?: RawPrice;
    topOffer?: RawPrice;
  };
}

export interface LeaderboardParams {
  period: LeaderboardPeriod;
  sort: LeaderboardSort;
  direction: SortDirection;
  limit: number;
  offset: number;
  blockchain: string;
  signal?: AbortSignal;
}

export const fetchCollectionLeaderboard = async ({
  period,
  sort,
  direction,
  limit,
  offset,
  blockchain,
  signal,
}: LeaderboardParams): Promise<LeaderboardCollection[]> => {
  const query = new URLSearchParams({
    blockchains: blockchain,
    period,
    sort,
    direction,
    limit: String(limit),
    offset: String(offset),
  });

  const data = await request<{ result?: RawLeaderboardItem[] }>(
    `/v2.0/data/leaderboard/collections?${query}`,
    { signal, urgent: true },
  );

  return (data.result ?? []).map((item) => ({
    id: item.id,
    sales: toNumber(item.sales) ?? 0,
    volume: toPrice(item.volume),
    floorChangePercent: toNumber(item.floorChangePercent),
    floorHistory: (item.floorHistory?.values ?? [])
      .map(toNumber)
      .filter((value): value is number => value !== undefined),
    owners: toNumber(item.globalStats?.owners),
    floor: toPrice(item.globalStats?.floor),
    topOffer: toPrice(item.globalStats?.topOffer),
  }));
};

// The leaderboard has no names or images and the API has no batch lookup, so each row
// loads its collection with a separate request.
interface RawContent {
  "@type"?: string;
  url?: string;
  representation?: string;
}

interface RawCollection {
  id: string;
  name?: string;
  meta?: { name?: string; content?: RawContent[] };
}

// Smallest suitable image first: the table shows it as a 32px avatar
const IMAGE_PREFERENCE = ["PREVIEW", "PORTRAIT", "BIG", "ORIGINAL", "INITIAL"];

const toHttpUrl = (url: string) =>
  url.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${url.slice("ipfs://".length).replace(/^ipfs\//, "")}` : url;

const pickImageUrl = (content: RawContent[] = []): string | undefined => {
  const images = content.filter((entry) => entry["@type"] === "IMAGE" && entry.url);
  for (const representation of IMAGE_PREFERENCE) {
    const match = images.find((entry) => entry.representation === representation);
    if (match?.url) return toHttpUrl(match.url);
  }
  return images[0]?.url ? toHttpUrl(images[0].url) : undefined;
};

export const fetchCollection = async (id: string, signal?: AbortSignal): Promise<CollectionInfo> => {
  // The ":" between blockchain and address is part of the id and stays unescaped
  const path = encodeURIComponent(id).replace(/%3A/gi, ":");
  const data = await request<RawCollection>(`/v0.1/collections/${path}`, { signal });
  return {
    id,
    name: data.meta?.name?.trim() || data.name?.trim() || undefined,
    imageUrl: pickImageUrl(data.meta?.content),
  };
};
