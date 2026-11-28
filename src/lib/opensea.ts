// OpenSea API v2 client (spec: https://api.opensea.io/api/v2/openapi.json).
//
// Requests go to the same-origin /api/opensea proxy — the Vite dev server locally,
// nginx in production — which adds the x-api-key header. The key stays on the server
// and is never part of the browser bundle.

const API_BASE = "/api/opensea";
const CHAIN = "ethereum";

export type CollectionPeriod = "one_day" | "seven_days" | "thirty_days";
/**
 * Rankings the page offers, always from the highest value down. The API also lists
 * sort_by=floor_price, but it answered 500 to every such request when this was written.
 */
export type CollectionSort = "volume" | "sales";

/** An amount in whatever currency the API names for it: floors and volumes can differ */
export interface Amount {
  value: number;
  symbol: string;
}

/** What a collection puts at the top of its page: a picture, possibly animated, or a video */
export type CollectionMedia =
  | { kind: "image"; url: string }
  | {
      kind: "video";
      url: string;
      /** A lighter encoding for narrow screens, when the host offers one */
      smallUrl?: string;
      /** A still frame: shown until the video plays, and instead of it when it cannot */
      posterUrl?: string;
    };

/** A banner as one still picture: the image itself, or the still frame of a video */
export const bannerStillUrl = (banner?: CollectionMedia) =>
  banner?.kind === "video" ? banner.posterUrl : banner?.url;

export interface CollectionSummary {
  slug: string;
  name: string;
  imageUrl?: string;
  /** The same picture, large enough to fill a card */
  coverUrl?: string;
  /** The owner's words about the collection, as plain text */
  description?: string;
  banner?: CollectionMedia;
  isVerified?: boolean;
}

export interface CollectionStats {
  floor?: Amount;
  owners?: number;
  /** All-time trading volume */
  totalVolume?: Amount;
  volume: Partial<Record<CollectionPeriod, Amount>>;
  sales: Partial<Record<CollectionPeriod, number>>;
}

export interface FloorHistory {
  /** Floor prices over the period, oldest first */
  values: number[];
  /** Change from the first point of the period to the last */
  changePercent?: number;
}

export class OpenSeaApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "OpenSeaApiError";
  }

  /**
   * The proxy is missing, or its API key is absent or invalid (OpenSea answers both
   * with 401): retrying won't help until the configuration is fixed.
   */
  get isConfigurationError() {
    return this.code === "PROXY_UNAVAILABLE" || this.status === 401 || this.status === 403;
  }

  get isRateLimited() {
    return this.status === 429;
  }
}

// A table page needs the list plus two requests per row, and the key allows a fixed
// number of requests per minute (x-ratelimit-limit). So every call goes through one
// queue: a few requests at a time, and all of them wait when the API refuses one
// because the allowance is used up.
const MAX_CONCURRENT_REQUESTS = 4;
const MAX_RATE_LIMIT_RETRIES = 2;
const DEFAULT_BACKOFF_MS = 5 * 1000;
// The allowance refills within a minute; the cap also guards against a wrong local clock
const MAX_BACKOFF_MS = 65 * 1000;

const queue: Array<() => Promise<void>> = [];
let activeRequests = 0;
let pausedUntil = 0;

const pump = () => {
  while (activeRequests < MAX_CONCURRENT_REQUESTS && queue.length > 0) {
    const job = queue.shift()!;
    activeRequests++;
    void job().finally(() => {
      activeRequests--;
      pump();
    });
  }
};

const abortError = (signal: AbortSignal) => signal.reason ?? new DOMException("Aborted", "AbortError");

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });

// Only a refusal pauses the queue. x-ratelimit-remaining cannot be trusted for this:
// OpenSea's CDN and the browser replay cached answers together with the headers of the
// request that filled the cache, so a stale "nothing left" shows up on healthy answers.
const noteRateLimit = (response: Response) => {
  if (response.status !== 429) return;

  const retryAfter = Number(response.headers.get("retry-after")) * 1000;
  const untilReset = Number(response.headers.get("x-ratelimit-reset")) * 1000 - Date.now();
  const delay = retryAfter > 0 ? retryAfter : untilReset > 0 ? untilReset : DEFAULT_BACKOFF_MS;
  pausedUntil = Math.max(pausedUntil, Date.now() + Math.min(delay, MAX_BACKOFF_MS));
};

const send = async (path: string, signal?: AbortSignal): Promise<Response> => {
  for (let attempt = 0; ; attempt++) {
    // The row may have left the screen while its request was waiting for its turn
    const wait = pausedUntil - Date.now();
    if (wait > 0) await sleep(wait, signal);
    if (signal?.aborted) throw abortError(signal);

    const response = await fetch(`${API_BASE}${path}`, {
      signal,
      headers: { Accept: "application/json" },
    });
    noteRateLimit(response);

    if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) continue;
    return response;
  }
};

interface RequestOptions {
  signal?: AbortSignal;
  /** Jump ahead of the queued per-row requests: the list itself must not wait behind them */
  urgent?: boolean;
}

const request = <T>(path: string, { signal, urgent }: RequestOptions = {}): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const job = async () => {
      try {
        const response = await send(path, signal);

        // A host without the proxy answers with the single-page app's index.html instead of JSON
        if (!response.headers.get("content-type")?.includes("json")) {
          throw new OpenSeaApiError(response.status, "PROXY_UNAVAILABLE", "OpenSea API proxy is not available");
        }

        const body = await response.json();
        if (!response.ok) {
          const message = Array.isArray(body?.errors) ? body.errors.join("; ") : response.statusText;
          throw new OpenSeaApiError(response.status, response.status === 429 ? "RATE_LIMITED" : "API_ERROR", message);
        }
        resolve(body as T);
      } catch (error) {
        reject(error);
      }
    };

    if (urgent) queue.unshift(job);
    else queue.push(job);
    pump();
  });

const toNumber = (value: unknown): number | undefined => {
  const parsed = typeof value === "string" && value !== "" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : undefined;
};

// --- Ranked list -----------------------------------------------------------------------

interface RawCollection {
  collection: string;
  name?: string | null;
  description?: string | null;
  image_url?: string | null;
  banner_image_url?: string | null;
  safelist_status?: string;
  is_disabled?: boolean;
  is_nsfw?: boolean;
}

// Twice the size each picture is drawn at, for sharp screens
const AVATAR_WIDTH = 64;
const HEADER_AVATAR_WIDTH = 128;
const ITEM_IMAGE_WIDTH = 500;
const COVER_WIDTH = 640;
const BANNER_WIDTH = 1600;
// An animated banner weighs several times a still one, and its weight grows with its area
const ANIMATED_BANNER_WIDTH = 1200;

// OpenSea's image host resizes on request, so a 32px avatar is not a full-size download
const resizedImageUrl = (url: string | null | undefined, width: number) => {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return undefined;
    if (parsed.hostname.endsWith("seadn.io") && !parsed.search) parsed.searchParams.set("w", String(width));
    return parsed.toString();
  } catch {
    return undefined;
  }
};

// A banner that is a video arrives as a still frame of it:
//   image.mux.com/<id>/thumbnail.jpg    the video is on Mux, which serves it as a file
//                                       from stream.mux.com/<id>/<quality>.mp4
//   *.seadn.io/<path>.mp4?frame-time=1  the same address without the query is the video
const MUX_THUMBNAIL_PATH = /^\/([A-Za-z0-9]+)\/thumbnail\.(?:jpg|png|webp)$/;
const VIDEO_PATH = /\.(?:mp4|webm)$/i;
const ANIMATED_IMAGE_PATH = /\.gif$/i;

const toBannerMedia = (url: string | null | undefined): CollectionMedia | undefined => {
  if (!url) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:") return undefined;

  const muxId = parsed.hostname === "image.mux.com" ? MUX_THUMBNAIL_PATH.exec(parsed.pathname)?.[1] : undefined;
  if (muxId) {
    return {
      kind: "video",
      url: `https://stream.mux.com/${muxId}/high.mp4`,
      smallUrl: `https://stream.mux.com/${muxId}/medium.mp4`,
      posterUrl: `https://image.mux.com/${muxId}/thumbnail.jpg?width=1280`,
    };
  }

  if (VIDEO_PATH.test(parsed.pathname)) {
    const video = `${parsed.origin}${parsed.pathname}`;
    return {
      kind: "video",
      url: video,
      posterUrl: parsed.hostname.endsWith("seadn.io") ? `${video}?frame-time=1` : undefined,
    };
  }

  const width = ANIMATED_IMAGE_PATH.test(parsed.pathname) ? ANIMATED_BANNER_WIDTH : BANNER_WIDTH;
  const image = resizedImageUrl(url, width);
  return image ? { kind: "image", url: image } : undefined;
};

// Descriptions are typed in by collection owners, often as Markdown. They are shown as
// one plain paragraph: link targets and emphasis marks go, the words stay.
const toPlainText = (text: string | null | undefined) => {
  const plain = (text ?? "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>)\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain || undefined;
};

/** What the list and the single-collection answers both say about how a collection looks */
const toPresentation = (item: RawCollection) => ({
  coverUrl: resizedImageUrl(item.image_url, COVER_WIDTH),
  description: toPlainText(item.description),
  banner: toBannerMedia(item.banner_image_url),
  isVerified: item.safelist_status === "verified",
});

/** The collections of a ranked list that may be shown, as the site describes a collection */
const toSummaries = (collections: RawCollection[] | undefined): CollectionSummary[] =>
  (collections ?? [])
    .filter((item) => !item.is_disabled && !item.is_nsfw)
    .map((item) => ({
      ...toPresentation(item),
      slug: item.collection,
      name: item.name?.trim() || item.collection,
      imageUrl: resizedImageUrl(item.image_url, AVATAR_WIDTH),
    }));

export interface TopCollectionsParams {
  period: CollectionPeriod;
  sort: CollectionSort;
  limit: number;
  cursor?: string;
  signal?: AbortSignal;
}

export interface TopCollectionsPage {
  collections: CollectionSummary[];
  /** Cursor of the next page; absent on the last one */
  next?: string;
}

export const fetchTopCollections = async ({
  period,
  sort,
  limit,
  cursor,
  signal,
}: TopCollectionsParams): Promise<TopCollectionsPage> => {
  const query = new URLSearchParams({
    chains: CHAIN,
    // one_day_volume, seven_days_sales, ...
    sort_by: `${period}_${sort}`,
    limit: String(limit),
  });
  if (cursor) query.set("cursor", cursor);

  const data = await request<{ collections?: RawCollection[]; next?: string | null }>(
    `/collections/top?${query}`,
    { signal, urgent: true },
  );

  return { collections: toSummaries(data.collections), next: data.next || undefined };
};

// --- One collection --------------------------------------------------------------------

interface RawStats {
  total?: {
    floor_price?: number | string;
    floor_price_symbol?: string;
    num_owners?: number | string;
    volume?: number | string;
    volume_symbol?: string;
  };
  intervals?: Array<{
    interval?: string;
    volume?: number | string;
    volume_symbol?: string;
    sales?: number | string;
  }>;
}

// The stats endpoint names its intervals in the singular, the ranking in the plural
const INTERVAL_PERIODS: Record<string, CollectionPeriod> = {
  one_day: "one_day",
  seven_day: "seven_days",
  thirty_day: "thirty_days",
};

export const fetchCollectionStats = async (slug: string, signal?: AbortSignal): Promise<CollectionStats> => {
  const data = await request<RawStats>(`/collections/${encodeURIComponent(slug)}/stats`, { signal });

  const stats: CollectionStats = { owners: toNumber(data.total?.num_owners), volume: {}, sales: {} };

  // A floor of 0 with no symbol means nothing is listed
  const floor = toNumber(data.total?.floor_price);
  if (floor !== undefined && floor > 0) {
    stats.floor = { value: floor, symbol: data.total?.floor_price_symbol ?? "" };
  }

  const totalVolume = toNumber(data.total?.volume);
  if (totalVolume !== undefined) {
    stats.totalVolume = { value: totalVolume, symbol: data.total?.volume_symbol ?? "" };
  }

  for (const interval of data.intervals ?? []) {
    const period = INTERVAL_PERIODS[interval.interval ?? ""];
    if (!period) continue;
    const volume = toNumber(interval.volume);
    if (volume !== undefined) stats.volume[period] = { value: volume, symbol: interval.volume_symbol ?? "" };
    stats.sales[period] = toNumber(interval.sales);
  }

  return stats;
};

const FLOOR_HISTORY_POINTS = 24;

export const fetchFloorHistory = async (
  slug: string,
  period: CollectionPeriod,
  signal?: AbortSignal,
): Promise<FloorHistory> => {
  const query = new URLSearchParams({ timeframe: period, resolution: String(FLOOR_HISTORY_POINTS) });
  const data = await request<{ floor_prices?: Array<{ time?: number; token_unit?: number | string | null }> }>(
    `/collections/${encodeURIComponent(slug)}/floor_prices?${query}`,
    { signal },
  );

  const values = [...(data.floor_prices ?? [])]
    .sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
    .map((point) => toNumber(point.token_unit))
    .filter((value): value is number => value !== undefined);

  const first = values[0];
  const last = values[values.length - 1];
  return {
    values,
    changePercent: values.length >= 2 && first > 0 ? ((last - first) / first) * 100 : undefined,
  };
};

// --- Collection page -------------------------------------------------------------------

export interface CollectionLink {
  label: string;
  url: string;
}

export interface CollectionDetail extends CollectionSummary {
  isVerified: boolean;
  /** Ethereum contract of the collection, when it has one */
  contractAddress?: string;
  totalSupply?: number;
  links: CollectionLink[];
  /** Dollar price of one unit of the currency listings are priced in */
  listingCurrency?: { symbol: string; usdPrice: number };
  /** Creator's share of each sale, in percent */
  royaltyPercent?: number;
}

interface RawCollectionDetail extends RawCollection {
  total_supply?: number | string;
  opensea_url?: string | null;
  project_url?: string | null;
  discord_url?: string | null;
  twitter_username?: string | null;
  instagram_username?: string | null;
  contracts?: Array<{ address?: string; chain?: string }>;
  pricing_currencies?: { listing_currency?: { symbol?: string; usd_price?: string | number } | null } | null;
  fees?: Array<{ fee?: number | string; recipient?: string | null }> | null;
}

// Collection fees list OpenSea's own marketplace fee next to the creator's. This is the
// address OpenSea's fee goes to; everything else in the list is the creator's royalty.
const OPENSEA_FEE_RECIPIENT = "0x0000a26b00c1f0df003000390027140000faa719";

// Links and handles are typed in by collection owners: only plain web addresses pass
const toWebUrl = (url?: string | null) => {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
};

const toHandleUrl = (base: string, handle?: string | null) =>
  handle && /^[A-Za-z0-9_.]+$/.test(handle) ? `${base}${handle}` : undefined;

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export const fetchCollectionDetail = async (slug: string, signal?: AbortSignal): Promise<CollectionDetail> => {
  const data = await request<RawCollectionDetail>(`/collections/${encodeURIComponent(slug)}`, {
    signal,
    urgent: true,
  });

  const links: Array<[string, string | undefined]> = [
    ["Website", toWebUrl(data.project_url)],
    ["X", toHandleUrl("https://x.com/", data.twitter_username)],
    ["Discord", toWebUrl(data.discord_url)],
    ["Instagram", toHandleUrl("https://www.instagram.com/", data.instagram_username)],
    // The collection's page on the market its numbers come from; the site's pages do not name it
    ["Market page", toWebUrl(data.opensea_url)],
  ];

  const contract = data.contracts?.find((entry) => entry.chain === CHAIN && ADDRESS_PATTERN.test(entry.address ?? ""));
  const currency = data.pricing_currencies?.listing_currency;
  const usdPrice = toNumber(currency?.usd_price);

  return {
    ...toPresentation(data),
    slug: data.collection,
    name: data.name?.trim() || data.collection,
    imageUrl: resizedImageUrl(data.image_url, HEADER_AVATAR_WIDTH),
    contractAddress: contract?.address,
    totalSupply: toNumber(data.total_supply),
    links: links.flatMap(([label, url]) => (url ? [{ label, url }] : [])),
    listingCurrency: currency?.symbol && usdPrice ? { symbol: currency.symbol, usdPrice } : undefined,
    royaltyPercent: data.fees
      ? data.fees
          .filter((entry) => entry.recipient?.toLowerCase() !== OPENSEA_FEE_RECIPIENT)
          .reduce((sum, entry) => sum + (toNumber(entry.fee) ?? 0), 0)
      : undefined,
  };
};

export interface CollectionItem {
  identifier: string;
  name: string;
  imageUrl?: string;
  openseaUrl?: string;
  /** Present only when a single item is looked up: the list does not carry it */
  rarityRank?: number;
}

interface RawNft {
  identifier: string;
  name?: string | null;
  image_url?: string | null;
  display_image_url?: string | null;
  opensea_url?: string | null;
  is_disabled?: boolean;
  is_nsfw?: boolean;
  rarity?: { rank?: number | string } | null;
  // Present when a single item is requested
  description?: string | null;
  token_standard?: string | null;
  traits?: Array<{ trait_type?: string | null; value?: unknown }> | null;
  owners?: Array<{ address?: string | null }> | null;
}

const toItem = (nft: RawNft, imageWidth = ITEM_IMAGE_WIDTH): CollectionItem => ({
  identifier: nft.identifier,
  name: nft.name?.trim() || `#${nft.identifier}`,
  imageUrl: resizedImageUrl(nft.display_image_url || nft.image_url, imageWidth),
  openseaUrl: toWebUrl(nft.opensea_url),
  rarityRank: toNumber(nft.rarity?.rank),
});

interface RawTokenAmount {
  value?: string | number;
  decimals?: number;
  symbol?: string | null;
}

// Prices arrive in the token's smallest unit: 6000000000000000000 with 18 decimals is 6
const toTokenAmount = (raw?: RawTokenAmount | null): Amount | undefined => {
  const value = toNumber(raw?.value);
  if (value === undefined) return undefined;
  return { value: value / 10 ** (raw?.decimals ?? 18), symbol: raw?.symbol ?? "" };
};

interface RawListing {
  asset?: { identifier?: string };
  price?: { current?: { currency?: string; decimals?: number; value?: string } };
}

const toListingPrice = (listing: RawListing) => {
  const current = listing.price?.current;
  return toTokenAmount(current && { value: current.value, decimals: current.decimals, symbol: current.currency });
};

export type ItemSort = "price_asc" | "price_desc" | "rarity" | "newest";

export interface ItemFilters {
  /** Only items with a listing. Price sorting and a price range imply it. */
  listedOnly: boolean;
  /** Bounds in the collection's listing currency */
  priceMin?: number;
  priceMax?: number;
  /** One value per trait type: the API combines traits with AND */
  traits: Record<string, string>;
}

export const isPriceSort = (sort: ItemSort) => sort === "price_asc" || sort === "price_desc";

/** Whether the request can only return listed items, whatever `listedOnly` says */
export const impliesListedOnly = (sort: ItemSort, filters: ItemFilters) =>
  isPriceSort(sort) || filters.priceMin !== undefined || filters.priceMax !== undefined;

const SORT_PARAMS: Record<ItemSort, { sort_by: string; sort_direction: string }> = {
  price_asc: { sort_by: "price", sort_direction: "asc" },
  price_desc: { sort_by: "price", sort_direction: "desc" },
  // For rarity the API's "desc" is rarest first
  rarity: { sort_by: "rarity", sort_direction: "desc" },
  newest: { sort_by: "created_date", sort_direction: "desc" },
};

export interface ItemsCursor {
  items?: string;
  listings?: string;
}

export interface ItemsPage {
  items: CollectionItem[];
  /** Cheapest listing of the items it is known for, by identifier. Cards load the rest. */
  prices: Record<string, Amount>;
  next?: ItemsCursor;
}

const ITEMS_PAGE_SIZE = 42;
// More listings than items per page: an item can have several listings, and the price
// list has to stay ahead of the item list
const LISTINGS_PAGE_SIZE = 100;

/**
 * One page of a collection's items. The item list has pictures but no prices. Only for
 * the plain "cheapest first" view is there a matching price list (the collection's best
 * listings, in the same order), so only then do prices arrive with the page.
 */
export const fetchCollectionItems = async (
  slug: string,
  sort: ItemSort,
  filters: ItemFilters,
  cursor?: ItemsCursor,
  signal?: AbortSignal,
): Promise<ItemsPage> => {
  const base = encodeURIComponent(slug);
  const traits = Object.entries(filters.traits);

  const itemsQuery = new URLSearchParams({ ...SORT_PARAMS[sort], limit: String(ITEMS_PAGE_SIZE) });
  if (filters.listedOnly || impliesListedOnly(sort, filters)) itemsQuery.set("is_listed", "true");
  if (filters.priceMin !== undefined) itemsQuery.set("price_min", String(filters.priceMin));
  if (filters.priceMax !== undefined) itemsQuery.set("price_max", String(filters.priceMax));
  if (traits.length > 0) {
    itemsQuery.set("traits", JSON.stringify(traits.map(([traitType, value]) => ({ traitType, value }))));
  }
  if (cursor?.items) itemsQuery.set("next", cursor.items);

  const listingsQuery = new URLSearchParams({ limit: String(LISTINGS_PAGE_SIZE) });
  if (cursor?.listings) listingsQuery.set("next", cursor.listings);

  const pricesComeWithPage =
    sort === "price_asc" && traits.length === 0 && filters.priceMin === undefined && filters.priceMax === undefined;
  // On later pages there may be no listings left to load
  const wantListings = pricesComeWithPage && (!cursor || Boolean(cursor.listings));

  const [items, listings] = await Promise.all([
    request<{ nfts?: RawNft[]; next?: string | null }>(`/collection/${base}/nfts?${itemsQuery}`, {
      signal,
      urgent: true,
    }),
    wantListings
      ? request<{ listings?: RawListing[]; next?: string | null }>(
          `/listings/collection/${base}/best?${listingsQuery}`,
          { signal, urgent: true },
        )
      : undefined,
  ]);

  // Cheapest first, so the first listing seen for an item is its price
  const prices: Record<string, Amount> = {};
  for (const listing of listings?.listings ?? []) {
    const identifier = listing.asset?.identifier;
    const price = toListingPrice(listing);
    if (identifier && price && !(identifier in prices)) prices[identifier] = price;
  }

  return {
    items: (items.nfts ?? []).filter((nft) => !nft.is_disabled && !nft.is_nsfw).map((nft) => toItem(nft)),
    prices,
    next: items.next ? { items: items.next, listings: listings?.next || undefined } : undefined,
  };
};

const PREVIEW_ITEMS = 4;
const PREVIEW_IMAGE_WIDTH = 200;

/** A few items with pictures, for the card shown when a collection is pointed at in the table */
export const fetchCollectionPreviewItems = async (slug: string, signal?: AbortSignal): Promise<CollectionItem[]> => {
  // Twice as many as shown: some items have no picture
  const data = await request<{ nfts?: RawNft[] }>(
    `/collection/${encodeURIComponent(slug)}/nfts?limit=${PREVIEW_ITEMS * 2}`,
    { signal, urgent: true },
  );

  return (data.nfts ?? [])
    .filter((nft) => !nft.is_disabled && !nft.is_nsfw)
    .map((nft) => toItem(nft, PREVIEW_IMAGE_WIDTH))
    .filter((item) => item.imageUrl)
    .slice(0, PREVIEW_ITEMS);
};

export interface TraitGroup {
  type: string;
  /** Most common first */
  values: { value: string; count: number }[];
}

/** Text traits of a collection with how many items carry each value */
export const fetchCollectionTraits = async (slug: string, signal?: AbortSignal): Promise<TraitGroup[]> => {
  const data = await request<{
    categories?: Record<string, string>;
    counts?: Record<string, Record<string, number | string>>;
  }>(`/traits/${encodeURIComponent(slug)}`, { signal });

  return Object.entries(data.counts ?? {})
    // Numeric traits are filtered by range, which the page does not offer
    .filter(([type]) => (data.categories?.[type] ?? "string") === "string")
    .map(([type, counts]) => ({
      type,
      values: Object.entries(counts)
        .map(([value, count]) => ({ value, count: toNumber(count) ?? 0 }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    }))
    .filter((group) => group.values.length > 0)
    .sort((a, b) => a.type.localeCompare(b.type));
};

export interface ItemLookup {
  item: CollectionItem;
  /** Absent when the item is not listed */
  price?: Amount;
}

// The API answers 404 for an unknown item or an item without listings, 400 for an id it cannot read
const isNotFound = (error: unknown) => error instanceof OpenSeaApiError && [400, 404].includes(error.status);

/** One item by its token id, or null when the collection has no such item */
export const fetchItemById = async (
  slug: string,
  contractAddress: string,
  identifier: string,
  signal?: AbortSignal,
): Promise<ItemLookup | null> => {
  const id = encodeURIComponent(identifier);

  let nft: RawNft | undefined;
  try {
    const data = await request<{ nft?: RawNft }>(`/chain/${CHAIN}/contract/${contractAddress}/nfts/${id}`, {
      signal,
      urgent: true,
    });
    nft = data.nft;
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
  if (!nft) return null;

  let price: Amount | undefined;
  try {
    const listing = await request<RawListing>(
      `/listings/collection/${encodeURIComponent(slug)}/nfts/${id}/best`,
      { signal, urgent: true },
    );
    price = toListingPrice(listing);
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }

  return { item: toItem(nft), price };
};

// The three lookups below are one request per card: the item list carries none of this.
// They are not urgent, so they queue behind whatever the page itself is loading.

/** Cheapest listing of one item, or null when it is not listed */
export const fetchItemPrice = async (slug: string, identifier: string, signal?: AbortSignal): Promise<Amount | null> => {
  try {
    const listing = await request<RawListing>(
      `/listings/collection/${encodeURIComponent(slug)}/nfts/${encodeURIComponent(identifier)}/best`,
      { signal },
    );
    return toListingPrice(listing) ?? null;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
};

/** Rarity rank of one item (1 is the rarest), or null when the collection is not ranked */
export const fetchItemRarity = async (
  contractAddress: string,
  identifier: string,
  signal?: AbortSignal,
): Promise<number | null> => {
  try {
    const data = await request<{ nft?: RawNft }>(
      `/chain/${CHAIN}/contract/${contractAddress}/nfts/${encodeURIComponent(identifier)}`,
      { signal },
    );
    return toNumber(data.nft?.rarity?.rank) ?? null;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
};

/** Price of the most recent sale of one item, or null when it has never been sold */
export const fetchItemLastSale = async (
  contractAddress: string,
  identifier: string,
  signal?: AbortSignal,
): Promise<Amount | null> => {
  try {
    const data = await request<{ asset_events?: RawSaleEvent[] }>(
      `/events/chain/${CHAIN}/contract/${contractAddress}/nfts/${encodeURIComponent(identifier)}?event_type=sale&limit=1`,
      { signal },
    );
    const payment = data.asset_events?.[0]?.payment;
    const price = toTokenAmount(payment && { ...payment, value: payment.quantity });
    // Some transfers are recorded as sales for nothing: that is not a price worth showing
    return price && price.value > 0 ? price : null;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
};

export interface OfferLevel {
  price: Amount;
  usdPrice?: number;
  /** Number of offers standing at this price */
  offers: number;
}

interface RawOfferAggregate {
  offer_price?: { token_unit?: number | string; symbol?: string | null; usd_price?: string | number };
  total_offers?: number | string;
}

/** Collection offers grouped by price, highest first */
export const fetchOfferLevels = async (slug: string, limit: number, signal?: AbortSignal): Promise<OfferLevel[]> => {
  const data = await request<{ offer_aggregates?: RawOfferAggregate[] }>(
    `/collections/${encodeURIComponent(slug)}/offer_aggregates?limit=${limit}`,
    { signal },
  );

  return (data.offer_aggregates ?? []).flatMap((level) => {
    const value = toNumber(level.offer_price?.token_unit);
    if (value === undefined) return [];
    return [
      {
        price: { value, symbol: level.offer_price?.symbol ?? "" },
        usdPrice: toNumber(level.offer_price?.usd_price),
        offers: toNumber(level.total_offers) ?? 0,
      },
    ];
  });
};

export interface CollectionSale {
  id: string;
  item: CollectionItem;
  price?: Amount;
  seller?: string;
  buyer?: string;
  /** Milliseconds since the epoch */
  timestamp: number;
  /** Transaction hash, when it is a well-formed one */
  transaction?: string;
}

interface RawSaleEvent {
  event_timestamp?: number;
  transaction?: string | null;
  order_hash?: string | null;
  payment?: { quantity?: string; decimals?: number; symbol?: string | null } | null;
  seller?: string | null;
  buyer?: string | null;
  nft?: RawNft | null;
}

export interface CollectionSalesPage {
  sales: CollectionSale[];
  next?: string;
}

const SALES_PAGE_SIZE = 25;
const SALE_IMAGE_WIDTH = 96;
const TRANSACTION_PATTERN = /^0x[0-9a-fA-F]{64}$/;

export const fetchCollectionSales = async (
  slug: string,
  cursor?: string,
  signal?: AbortSignal,
): Promise<CollectionSalesPage> => {
  const query = new URLSearchParams({ event_type: "sale", limit: String(SALES_PAGE_SIZE) });
  if (cursor) query.set("next", cursor);

  const data = await request<{ asset_events?: RawSaleEvent[]; next?: string | null }>(
    `/events/collection/${encodeURIComponent(slug)}?${query}`,
    { signal },
  );

  return {
    sales: (data.asset_events ?? []).flatMap((event, index) => {
      if (!event.nft) return [];
      return [
        {
          id: `${event.transaction ?? event.order_hash ?? cursor ?? "first"}:${event.nft.identifier}:${index}`,
          item: toItem(event.nft, SALE_IMAGE_WIDTH),
          price: toTokenAmount(event.payment && { ...event.payment, value: event.payment.quantity }),
          seller: event.seller ?? undefined,
          buyer: event.buyer ?? undefined,
          timestamp: (event.event_timestamp ?? 0) * 1000,
          transaction: TRANSACTION_PATTERN.test(event.transaction ?? "") ? event.transaction! : undefined,
        },
      ];
    }),
    next: data.next || undefined,
  };
};

// --- Item page -------------------------------------------------------------------------

export interface ItemTrait {
  type: string;
  value: string;
}

export interface ItemDetail extends CollectionItem {
  description?: string;
  /** "ERC721", "ERC1155" */
  tokenStandard?: string;
  /** The holder, when the item has exactly one */
  owner?: string;
  ownerCount: number;
  traits: ItemTrait[];
}

const ITEM_PAGE_IMAGE_WIDTH = 1000;

/** Everything the item page shows about the item itself, or null when there is no such item */
export const fetchItemDetail = async (
  contractAddress: string,
  identifier: string,
  signal?: AbortSignal,
): Promise<ItemDetail | null> => {
  let nft: RawNft | undefined;
  try {
    const data = await request<{ nft?: RawNft }>(
      `/chain/${CHAIN}/contract/${contractAddress}/nfts/${encodeURIComponent(identifier)}`,
      { signal, urgent: true },
    );
    nft = data.nft;
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
  if (!nft || nft.is_disabled || nft.is_nsfw) return null;

  const owners = (nft.owners ?? []).flatMap((entry) => (entry.address ? [entry.address] : []));

  return {
    ...toItem(nft, ITEM_PAGE_IMAGE_WIDTH),
    description: nft.description?.trim() || undefined,
    tokenStandard: nft.token_standard?.toUpperCase() || undefined,
    owner: owners.length === 1 ? owners[0] : undefined,
    ownerCount: owners.length,
    traits: (nft.traits ?? [])
      .flatMap((trait) =>
        trait.trait_type && trait.value !== null && trait.value !== undefined
          ? [{ type: trait.trait_type, value: String(trait.value) }]
          : [],
      )
      .sort((a, b) => a.type.localeCompare(b.type)),
  };
};

interface RawOrder extends RawListing {
  protocol_data?: { parameters?: { offerer?: string | null; endTime?: string | number | null } | null } | null;
}

const toExpiry = (order: RawOrder) => {
  const seconds = toNumber(order.protocol_data?.parameters?.endTime);
  return seconds ? seconds * 1000 : undefined;
};

export interface ItemListing {
  price: Amount;
  /** Milliseconds since the epoch */
  expiresAt?: number;
  seller?: string;
}

/** The cheapest active listing of one item, or null when it is not listed */
export const fetchItemListing = async (
  slug: string,
  identifier: string,
  signal?: AbortSignal,
): Promise<ItemListing | null> => {
  try {
    const order = await request<RawOrder>(
      `/listings/collection/${encodeURIComponent(slug)}/nfts/${encodeURIComponent(identifier)}/best`,
      { signal, urgent: true },
    );
    const price = toListingPrice(order);
    if (!price) return null;
    return { price, expiresAt: toExpiry(order), seller: order.protocol_data?.parameters?.offerer ?? undefined };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
};

export interface ItemEvent {
  id: string;
  /** "Sale", "Listing", "Offer", "Transfer", "Mint" */
  label: string;
  price?: Amount;
  from?: string;
  to?: string;
  /** Milliseconds since the epoch */
  timestamp: number;
  transaction?: string;
}

interface RawItemEvent extends RawSaleEvent {
  event_type?: string | null;
  order_type?: string | null;
  maker?: string | null;
  taker?: string | null;
  from_address?: string | null;
  to_address?: string | null;
}

export interface ItemEventsPage {
  events: ItemEvent[];
  next?: string;
}

const ITEM_EVENTS_PAGE_SIZE = 20;
const ZERO_ADDRESS = /^0x0{40}$/;

const ORDER_LABELS: Record<string, string> = {
  listing: "Listing",
  item_offer: "Offer",
  offer: "Offer",
  trait_offer: "Trait offer",
  collection_offer: "Collection offer",
};

const toEventLabel = (event: RawItemEvent) => {
  if (event.event_type === "sale") return "Sale";
  if (event.event_type === "mint") return "Mint";
  // A transfer out of the zero address is the item being created
  if (event.event_type === "transfer") return ZERO_ADDRESS.test(event.from_address ?? "") ? "Mint" : "Transfer";
  if (event.event_type === "order") return ORDER_LABELS[event.order_type ?? ""] ?? "Order";
  return "Event";
};

/** What has happened to one item, newest first */
export const fetchItemEvents = async (
  contractAddress: string,
  identifier: string,
  cursor?: string,
  signal?: AbortSignal,
): Promise<ItemEventsPage> => {
  const query = new URLSearchParams({ limit: String(ITEM_EVENTS_PAGE_SIZE) });
  if (cursor) query.set("next", cursor);

  const data = await request<{ asset_events?: RawItemEvent[]; next?: string | null }>(
    `/events/chain/${CHAIN}/contract/${contractAddress}/nfts/${encodeURIComponent(identifier)}?${query}`,
    { signal },
  );

  return {
    events: (data.asset_events ?? []).map((event, index) => {
      const price = toTokenAmount(event.payment && { ...event.payment, value: event.payment.quantity });
      const from = event.seller ?? event.from_address ?? event.maker ?? undefined;
      const to = event.buyer ?? event.to_address ?? event.taker ?? undefined;
      return {
        id: `${event.transaction || event.order_hash || cursor || "first"}:${event.event_timestamp}:${index}`,
        label: toEventLabel(event),
        price: price && price.value > 0 ? price : undefined,
        from: from && !ZERO_ADDRESS.test(from) ? from : undefined,
        to: to || undefined,
        timestamp: (event.event_timestamp ?? 0) * 1000,
        transaction: TRANSACTION_PATTERN.test(event.transaction ?? "") ? event.transaction! : undefined,
      };
    }),
    next: data.next || undefined,
  };
};

// --- Marketplace feed ------------------------------------------------------------------

/** Which of OpenSea's lists the marketplace takes its collections from */
export type FeedSource = "trending" | "drops" | "top";

interface RawDrop {
  collection_slug?: string | null;
  collection_name?: string | null;
  image_url?: string | null;
}

const FEED_COLLECTIONS = 24;

/** The collections of one source, in the order OpenSea ranks them */
export const fetchFeedCollections = async (source: FeedSource, signal?: AbortSignal): Promise<CollectionSummary[]> => {
  if (source === "top") {
    const page = await fetchTopCollections({ period: "one_day", sort: "volume", limit: FEED_COLLECTIONS, signal });
    return page.collections;
  }

  if (source === "drops") {
    const query = new URLSearchParams({ type: "recently_minted", chains: CHAIN, limit: String(FEED_COLLECTIONS) });
    const data = await request<{ drops?: RawDrop[] }>(`/drops?${query}`, { signal, urgent: true });

    // A collection with several mint stages is listed once per stage
    const seen = new Set<string>();
    return (data.drops ?? []).flatMap((drop) => {
      const slug = drop.collection_slug;
      if (!slug || seen.has(slug)) return [];
      seen.add(slug);
      return [
        {
          slug,
          name: drop.collection_name?.trim() || slug,
          imageUrl: resizedImageUrl(drop.image_url, AVATAR_WIDTH),
          coverUrl: resizedImageUrl(drop.image_url, COVER_WIDTH),
        },
      ];
    });
  }

  const query = new URLSearchParams({ timeframe: "one_day", chains: CHAIN, limit: String(FEED_COLLECTIONS) });
  const data = await request<{ collections?: RawCollection[] }>(`/collections/trending?${query}`, {
    signal,
    urgent: true,
  });
  return toSummaries(data.collections);
};

/** One item as it was put up for sale: what a listing event says about it */
export interface FreshListing {
  slug: string;
  contractAddress: string;
  identifier: string;
  name: string;
  imageUrl?: string;
  /** The same picture, large enough to be shown alone */
  largeImageUrl?: string;
  /** The price it was listed at. The listing may have been filled or cancelled since. */
  price: Amount;
  /** Milliseconds since the epoch */
  listedAt: number;
  expiresAt?: number;
}

export interface CollectionFeed {
  /** The latest listing of each item, newest first */
  listings: FreshListing[];
  /** Newest first */
  sales: CollectionSale[];
}

interface RawFeedEvent extends RawSaleEvent {
  event_type?: string | null;
  order_type?: string | null;
  is_private_listing?: boolean | null;
  expiration_date?: number | string | null;
  // A sale names its item "nft", an order names it "asset"
  asset?: (RawNft & { contract?: string | null }) | null;
}

// Bots relist the same items every few minutes, so fifty events are a dozen to forty
// different items. The API gives more when asked, but every event carries its item's
// whole trait list, and the page asks for several collections at once.
const FEED_EVENTS = 50;

/** The newest listings and sales of one collection, from a single request */
export const fetchCollectionFeed = async (slug: string, signal?: AbortSignal): Promise<CollectionFeed> => {
  const query = new URLSearchParams({ limit: String(FEED_EVENTS) });
  query.append("event_type", "listing");
  query.append("event_type", "sale");

  const data = await request<{ asset_events?: RawFeedEvent[] }>(
    `/events/collection/${encodeURIComponent(slug)}?${query}`,
    { signal, urgent: true },
  );

  const listings = new Map<string, FreshListing>();
  const sales: CollectionSale[] = [];
  // Events come newest first: an item met in a sale has been sold since any listing below it
  const sold = new Set<string>();

  (data.asset_events ?? []).forEach((event, index) => {
    const timestamp = (event.event_timestamp ?? 0) * 1000;
    const price = toTokenAmount(event.payment && { ...event.payment, value: event.payment.quantity });

    if (event.event_type === "sale") {
      const nft = event.nft;
      if (!nft) return;
      sold.add(nft.identifier);
      // Some transfers are recorded as sales for nothing: that is not a price worth showing
      if (nft.is_disabled || nft.is_nsfw || !price || price.value <= 0) return;
      sales.push({
        id: `${event.transaction ?? event.order_hash ?? "sale"}:${nft.identifier}:${index}`,
        item: toItem(nft, SALE_IMAGE_WIDTH),
        price,
        seller: event.seller ?? undefined,
        buyer: event.buyer ?? undefined,
        timestamp,
        transaction: TRANSACTION_PATTERN.test(event.transaction ?? "") ? event.transaction! : undefined,
      });
      return;
    }

    const asset = event.asset;
    if (event.event_type !== "order" || event.order_type !== "listing" || event.is_private_listing || !asset) return;
    if (asset.is_disabled || asset.is_nsfw || !ADDRESS_PATTERN.test(asset.contract ?? "")) return;
    if (sold.has(asset.identifier) || listings.has(asset.identifier)) return;
    if (!price || price.value <= 0) return;

    const item = toItem(asset);
    const expiry = toNumber(event.expiration_date);
    listings.set(asset.identifier, {
      slug,
      contractAddress: asset.contract!,
      identifier: asset.identifier,
      name: item.name,
      imageUrl: item.imageUrl,
      largeImageUrl: resizedImageUrl(asset.display_image_url || asset.image_url, ITEM_PAGE_IMAGE_WIDTH),
      price,
      listedAt: timestamp,
      expiresAt: expiry ? expiry * 1000 : undefined,
    });
  });

  return { listings: [...listings.values()], sales };
};
