import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { FeedItem } from "@/hooks/useMarketFeed";

// The shortlist is kept in the visitor's browser and nowhere else: it needs no account,
// and it is nobody's business but theirs.
const STORAGE_KEY = "purenft:shortlist";
const LIMIT = 60;

const listeners = new Set<() => void>();
// The parsed list is reused while the stored text stays the same, so React is handed
// the same array between changes
let cache: { raw: string | null; items: FeedItem[] } = { raw: null, items: [] };

const isSavedItem = (value: unknown): value is FeedItem => {
  const item = value as Partial<FeedItem> | null;
  return (
    typeof item === "object" &&
    item !== null &&
    typeof item.key === "string" &&
    typeof item.slug === "string" &&
    typeof item.identifier === "string" &&
    typeof item.name === "string" &&
    typeof item.collectionName === "string" &&
    typeof item.listedAt === "number" &&
    typeof item.price?.value === "number" &&
    typeof item.price?.symbol === "string" &&
    (item.imageUrl === undefined || (typeof item.imageUrl === "string" && item.imageUrl.startsWith("https://")))
  );
};

const read = (): FeedItem[] => {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage is switched off: the shortlist then lasts as long as the page
    return cache.items;
  }
  if (raw === cache.raw) return cache.items;

  let items: FeedItem[] = [];
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) items = parsed.filter(isSavedItem);
  } catch {
    // Text that is not a list is treated as an empty shortlist
  }
  cache = { raw, items };
  return items;
};

const write = (items: FeedItem[]) => {
  const raw = JSON.stringify(items);
  cache = { raw, items };
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Kept in memory only
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another tab of the site changed the list
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

const NOTHING: FeedItem[] = [];

/** NFTs the visitor has marked to come back to, newest mark first */
export const useShortlist = () => {
  const items = useSyncExternalStore(subscribe, read, () => NOTHING);
  const keys = useMemo(() => new Set(items.map((item) => item.key)), [items]);

  const toggle = useCallback((item: FeedItem) => {
    const current = read();
    if (current.some((saved) => saved.key === item.key)) {
      write(current.filter((saved) => saved.key !== item.key));
      return;
    }
    // Only what a card shows is kept
    const saved: FeedItem = {
      key: item.key,
      slug: item.slug,
      contractAddress: item.contractAddress,
      identifier: item.identifier,
      name: item.name,
      imageUrl: item.imageUrl,
      price: item.price,
      listedAt: item.listedAt,
      collectionName: item.collectionName,
    };
    write([saved, ...current].slice(0, LIMIT));
  }, []);

  const clear = useCallback(() => write([]), []);

  return { items, keys, toggle, clear };
};
