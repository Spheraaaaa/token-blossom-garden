import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  fetchCollection,
  fetchCollectionLeaderboard,
  RaribleApiError,
  type CollectionInfo,
  type LeaderboardPeriod,
  type LeaderboardSort,
  type SortDirection,
} from "@/lib/rarible";

export const LEADERBOARD_PAGE_SIZE = 25;
export const LEADERBOARD_BLOCKCHAIN = "ETHEREUM";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// A missing key or an unknown collection fails the same way every time, and the client
// has already waited out and retried rate limits itself
const shouldRetry = (failureCount: number, error: unknown) => {
  if (error instanceof RaribleApiError) {
    if (error.isConfigurationError || [400, 404, 429].includes(error.status)) return false;
  }
  return failureCount < 2;
};

interface LeaderboardOptions {
  period: LeaderboardPeriod;
  sort: LeaderboardSort;
  direction: SortDirection;
}

export const useCollectionLeaderboard = ({ period, sort, direction }: LeaderboardOptions) =>
  useInfiniteQuery({
    queryKey: ["rarible", "leaderboard", LEADERBOARD_BLOCKCHAIN, period, sort, direction],
    queryFn: ({ pageParam, signal }) =>
      fetchCollectionLeaderboard({
        period,
        sort,
        direction,
        limit: LEADERBOARD_PAGE_SIZE,
        offset: pageParam,
        blockchain: LEADERBOARD_BLOCKCHAIN,
        signal,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < LEADERBOARD_PAGE_SIZE ? undefined : allPages.length * LEADERBOARD_PAGE_SIZE,
    // Same lifetime as the nginx cache: fresh enough for a trending list, and each
    // refresh costs API quota
    staleTime: 5 * MINUTE,
    // Keep the current rows on screen while another period or sort order loads
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

// Names and images rarely change, while every lookup costs a second of API quota, so
// they are kept in the browser between visits.
const INFO_STORAGE_KEY = "rarible:collections:v1";
const INFO_TTL = 7 * DAY;

type StoredInfo = CollectionInfo & { savedAt: number };

const loadStoredInfo = (): Map<string, StoredInfo> => {
  try {
    const entries: StoredInfo[] = JSON.parse(localStorage.getItem(INFO_STORAGE_KEY) ?? "[]");
    const cutoff = Date.now() - INFO_TTL;
    return new Map(entries.filter((entry) => entry.savedAt > cutoff).map((entry) => [entry.id, entry]));
  } catch {
    // Storage is blocked or holds something unreadable: start empty
    return new Map();
  }
};

const storedInfo = loadStoredInfo();

const rememberInfo = (info: CollectionInfo) => {
  storedInfo.set(info.id, { ...info, savedAt: Date.now() });
  try {
    localStorage.setItem(INFO_STORAGE_KEY, JSON.stringify([...storedInfo.values()]));
  } catch {
    // Storage is full or blocked: the in-memory copy still serves this visit
  }
};

export const useCollectionInfo = (id: string) =>
  useQuery({
    queryKey: ["rarible", "collection", id],
    queryFn: async ({ signal }) => {
      const info = await fetchCollection(id, signal);
      rememberInfo(info);
      return info;
    },
    initialData: () => storedInfo.get(id),
    initialDataUpdatedAt: () => storedInfo.get(id)?.savedAt,
    staleTime: INFO_TTL,
    gcTime: DAY,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
