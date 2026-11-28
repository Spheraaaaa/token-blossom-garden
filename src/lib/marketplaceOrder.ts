// Display order for the marketplace: a fresh shuffle on every visit, with NFTs
// shown during recent visits pushed to the end so each visit opens on different ones.

/**
 * Which NFTs the marketplace offers, as a PostgREST `or` filter: the ones nobody owns
 * yet, and the ones their owner has put up for sale.
 */
export const MARKETPLACE_FILTER = "owner_id.is.null,for_sale.eq.true";

const STORAGE_KEY = "marketplace:shown-history";
const MAX_VISITS = 20;
const MAX_TRACKED_IDS = 600;

interface VisitRecord {
  visitId: string;
  ids: string[];
}

const readHistory = (): VisitRecord[] => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (visit): visit is VisitRecord =>
        !!visit && typeof visit.visitId === "string" && Array.isArray(visit.ids)
    );
  } catch {
    return [];
  }
};

const writeHistory = (history: VisitRecord[]) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Storage unavailable (private mode, quota): the order is still shuffled, just without history.
  }
};

/** Fisher–Yates shuffle; returns a new array. */
export const shuffle = <T,>(items: readonly T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/**
 * Random order for one visit. NFTs never shown in this browser session come first,
 * then the ones shown longest ago; the most recently shown come last.
 */
export const buildVisitOrder = (ids: readonly string[]): string[] => {
  const recency = new Map<string, number>();
  readHistory().forEach((visit, visitIndex) => {
    visit.ids.forEach((id) => recency.set(id, visitIndex + 1));
  });

  // Array.prototype.sort is stable, so the shuffle survives inside each recency group.
  return shuffle(ids).sort((a, b) => (recency.get(a) ?? 0) - (recency.get(b) ?? 0));
};

/** Remembers which NFTs were loaded during the given visit. */
export const recordShown = (visitId: string, ids: readonly string[]) => {
  if (ids.length === 0) return;

  const history = readHistory();
  let visit = history.find((entry) => entry.visitId === visitId);
  if (!visit) {
    visit = { visitId, ids: [] };
    history.push(visit);
  }
  visit.ids = [...new Set([...visit.ids, ...ids])];

  while (history.length > MAX_VISITS) history.shift();

  let trackedIds = history.reduce((sum, entry) => sum + entry.ids.length, 0);
  while (history.length > 1 && trackedIds > MAX_TRACKED_IDS) {
    trackedIds -= history.shift()!.ids.length;
  }

  writeHistory(history);
};
