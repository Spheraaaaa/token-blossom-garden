import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { FloorChange } from "@/components/collections/FloorChange";
import { Skeleton } from "@/components/ui/skeleton";
import type { MarketPulseRow } from "@/hooks/useOpenSeaCollections";
import { EMPTY, formatAmount, formatCount } from "@/lib/collectionFormat";
import { cn } from "@/lib/utils";

// Collections on the board: the head of the day's ranking by volume
const BOARD_ROWS = 6;

// Rank, collection, floor, change, volume. On a phone the floor and its change move
// under the collection's name
const COLUMNS =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[1.25rem_minmax(0,1fr)_6.5rem_4.5rem_7rem] sm:gap-x-4";

const Avatar = ({ url }: { url?: string }) => {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg bg-muted object-cover"
    />
  ) : (
    <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-lg bg-muted" />
  );
};

interface BoardRowProps {
  row: MarketPulseRow;
  rank: number;
  /** The collection's 24-hour volume as a share of the leader's, from 0 to 1 */
  share: number;
  /** Its numbers have arrived or failed: an empty cell is a dash, not a skeleton */
  isSettled: boolean;
}

const BoardRow = ({ row, rank, share, isSettled }: BoardRowProps) => {
  const { collection, stats, history } = row;

  const cell = (value: ReactNode, isLoaded: boolean, width: string) =>
    isLoaded ? value : isSettled ? EMPTY : <Skeleton className={cn("inline-block h-4 align-middle", width)} />;

  const floor = cell(formatAmount(stats?.floor), Boolean(stats), "w-14");
  const change = cell(<FloorChange percent={history?.changePercent} />, Boolean(history), "w-9");
  const volume = cell(formatAmount(stats?.volume.one_day), Boolean(stats), "w-16");

  return (
    <li className="relative">
      {/* The row is its own bar chart: the fill runs as far as the collection's volume
          goes against the leader's */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary/[0.16] to-primary/[0.04] transition-[width] duration-700 ease-out motion-reduce:transition-none"
        style={{ width: `${Math.round(share * 100)}%` }}
      />
      <Link
        to={`/collections/${encodeURIComponent(collection.slug)}`}
        className={cn(COLUMNS, "group relative px-4 py-3.5 transition-colors hover:bg-muted/40 sm:px-6")}
      >
        <span className="text-sm tabular-nums text-muted-foreground">{rank}</span>

        <span className="flex min-w-0 items-center gap-3">
          <Avatar url={collection.imageUrl} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-foreground transition-colors group-hover:text-primary">
              {collection.name}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-muted-foreground sm:hidden">
              <span>Floor {floor}</span>
              {change}
            </span>
          </span>
        </span>

        <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
          <span className="sr-only">Floor </span>
          {floor}
        </span>
        <span className="hidden text-right text-sm tabular-nums sm:block">{change}</span>
        <span className="text-right text-sm font-semibold tabular-nums text-foreground">
          <span className="sr-only">Volume in 24 hours </span>
          {volume}
        </span>
      </Link>
    </li>
  );
};

interface MarketBoardProps {
  /** Today's top collections by volume with their numbers, in ranking order */
  rows: MarketPulseRow[];
  isPending: boolean;
  /** Every collection has its numbers, so they can be added up */
  isSettled: boolean;
}

/**
 * The day's ranking as a board: the leading collections with a bar of their volume, and
 * next to it what all of them traded together. Every figure is market data the page has
 * already loaded for its ticker.
 */
export const MarketBoard = ({ rows, isPending, isSettled }: MarketBoardProps) => {
  const board = rows.slice(0, BOARD_ROWS);
  const leaderVolume = Math.max(0, ...board.map((row) => row.stats?.volume.one_day?.value ?? 0));

  // Added up over the collections that answered in the leader's currency
  const totals = useMemo(() => {
    const symbol = rows.find((row) => row.stats?.volume.one_day)?.stats?.volume.one_day?.symbol;
    const counted = rows.filter((row) => row.stats?.volume.one_day?.symbol === symbol && symbol !== undefined);
    return {
      collections: counted.length,
      volume:
        symbol === undefined
          ? undefined
          : { value: counted.reduce((sum, row) => sum + (row.stats?.volume.one_day?.value ?? 0), 0), symbol },
      sales: counted.length ? counted.reduce((sum, row) => sum + (row.stats?.sales.one_day ?? 0), 0) : undefined,
    };
  }, [rows]);

  // Whose volume and sales the two figures are: the day's leaders, not the site's own
  const counted = totals.collections || rows.length;
  const leaders = counted > 0 ? `Top ${counted}` : "Top collections";

  const figure = (value: string) =>
    isSettled ? value : <Skeleton className="inline-block h-8 w-28 align-middle md:h-9" />;

  return (
    <div className="container mx-auto px-4 py-20 sm:px-6 md:py-28">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="flex items-center gap-2.5 text-sm font-semibold uppercase tracking-wider text-foreground">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Live market
          </p>
          <h2 className="mt-5 font-display text-3xl font-bold text-foreground md:text-5xl">
            See where the market is moving
          </h2>
          <p className="mt-4 max-w-md text-lg text-muted-foreground">
            The collections pulling in the most volume today, with floors and 24-hour moves side by side. Spot the
            momentum and pick your next piece.
          </p>

          <dl className="mt-10 grid max-w-md grid-cols-2 border-y border-border">
            <div className="flex flex-col-reverse py-6 pr-6">
              <dt className="mt-1 text-sm text-muted-foreground">{leaders} · 24h volume</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-foreground md:text-3xl">
                {figure(formatAmount(totals.volume))}
              </dd>
            </div>
            <div className="flex flex-col-reverse border-l border-border py-6 pl-6">
              <dt className="mt-1 text-sm text-muted-foreground">{leaders} · 24h sales</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-foreground md:text-3xl">
                {figure(formatCount(totals.sales))}
              </dd>
            </div>
          </dl>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div
            aria-hidden="true"
            className={cn(
              COLUMNS,
              "border-b border-border px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground sm:px-6",
            )}
          >
            <span>#</span>
            <span>Collection</span>
            <span className="hidden text-right sm:block">Floor</span>
            <span className="hidden text-right sm:block">24h</span>
            <span className="text-right">Volume</span>
          </div>

          {isPending ? (
            <div className="divide-y divide-border/60" aria-hidden="true">
              {Array.from({ length: BOARD_ROWS }, (_, index) => (
                <div key={index} className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="ml-auto h-4 w-16" />
                </div>
              ))}
            </div>
          ) : board.length === 0 ? (
            <p className="px-4 py-12 text-center text-muted-foreground sm:px-6">
              The ranking could not be loaded. Try again in a few minutes.
            </p>
          ) : (
            <ol className="divide-y divide-border/60" aria-label="Today's top collections by volume">
              {board.map((row, index) => (
                <BoardRow
                  key={row.collection.slug}
                  row={row}
                  rank={index + 1}
                  share={leaderVolume > 0 ? (row.stats?.volume.one_day?.value ?? 0) / leaderVolume : 0}
                  isSettled={isSettled}
                />
              ))}
            </ol>
          )}

          <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-4 sm:px-6">
            <span className="text-sm text-muted-foreground">Ranked by volume over the last 24 hours</span>
            <Link
              to="/collections"
              className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              All collections
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
