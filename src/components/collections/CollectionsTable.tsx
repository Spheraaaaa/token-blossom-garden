import { useState, type HTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDown } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollectionPreview } from "@/hooks/useCollectionPreview";
import { useCollectionStats, useFloorHistory } from "@/hooks/useOpenSeaCollections";
import { formatAmount, formatCount, roundPercent } from "@/lib/collectionFormat";
import type { CollectionPeriod, CollectionSort, CollectionSummary } from "@/lib/opensea";
import { cn } from "@/lib/utils";
import { FloorChange } from "./FloorChange";
import { FloorSparkline, type Trend } from "./FloorSparkline";

type ColumnKey = "floor" | "floorChange" | "sales" | "owners" | "volume" | "chart";

interface Column {
  key: ColumnKey;
  label: string;
  /** Full name for abbreviated labels */
  title?: string;
  /** Ranking this column maps to; columns without it are not sortable */
  sort?: CollectionSort;
  /** Value depends on the selected period, so the period is shown in the header */
  periodic?: boolean;
  /** Narrow screens keep only floor, floor change and volume */
  visibility?: string;
}

const COLUMNS: Column[] = [
  { key: "floor", label: "Floor" },
  { key: "floorChange", label: "Fl. ch", title: "Floor change", periodic: true },
  { key: "sales", label: "Sales", sort: "sales", periodic: true, visibility: "hidden md:table-cell" },
  { key: "owners", label: "Owners", visibility: "hidden lg:table-cell" },
  { key: "volume", label: "Volume", sort: "volume", periodic: true },
  { key: "chart", label: "Floor", title: "Floor price chart", periodic: true, visibility: "hidden lg:table-cell" },
];

const SKELETON_ROWS = 10;

const getTrend = (changePercent?: number): Trend => {
  const change = changePercent === undefined ? 0 : roundPercent(changePercent);
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
};

const CollectionCell = ({ slug, name, imageUrl }: CollectionSummary) => {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const shownImageUrl = imageUrl && imageUrl !== failedImageUrl ? imageUrl : undefined;

  return (
    <Link to={`/collections/${encodeURIComponent(slug)}`} className="group flex min-w-0 items-center gap-3">
      {shownImageUrl ? (
        <img
          src={shownImageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedImageUrl(shownImageUrl)}
          className="h-8 w-8 shrink-0 rounded-lg bg-muted object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold uppercase text-muted-foreground"
        >
          {name.charAt(0)}
        </span>
      )}
      <span className="truncate font-medium text-foreground transition-colors group-hover:text-primary" title={name}>
        {name}
      </span>
    </Link>
  );
};

const HEADER_CELL = "px-2 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground first:pl-3 last:pr-3 md:px-4 md:first:pl-4 md:last:pr-4";
const BODY_CELL = "px-2 py-3 first:pl-3 last:pr-3 md:px-4 md:first:pl-4 md:last:pr-4";

const CellSkeleton = ({ className = "w-12" }: { className?: string }) => (
  <Skeleton className={cn("ml-auto h-4", className)} />
);

// The list gives only the name and image: each row loads its own numbers
interface CollectionRowProps {
  collection: CollectionSummary;
  period: CollectionPeriod;
  /** Mouse handlers of the preview card that follows the pointer */
  previewHandlers: HTMLAttributes<HTMLTableRowElement>;
}

const CollectionRow = ({ collection, period, previewHandlers }: CollectionRowProps) => {
  const stats = useCollectionStats(collection.slug);
  const history = useFloorHistory(collection.slug, period);

  const cells: Record<ColumnKey, ReactNode> = {
    floor: stats.isPending ? <CellSkeleton /> : formatAmount(stats.data?.floor),
    floorChange: history.isPending ? <CellSkeleton className="w-10" /> : <FloorChange percent={history.data?.changePercent} />,
    sales: stats.isPending ? <CellSkeleton /> : formatCount(stats.data?.sales[period]),
    owners: stats.isPending ? <CellSkeleton /> : formatCount(stats.data?.owners),
    volume: stats.isPending ? <CellSkeleton className="w-16" /> : formatAmount(stats.data?.volume[period]),
    chart: history.isPending ? (
      <CellSkeleton className="h-6 w-[72px]" />
    ) : (
      <FloorSparkline values={history.data?.values ?? []} trend={getTrend(history.data?.changePercent)} />
    ),
  };

  return (
    <tr {...previewHandlers} className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40">
      <th scope="row" className={cn(BODY_CELL, "max-w-[8.5rem] text-left font-normal sm:max-w-xs")}>
        <CollectionCell {...collection} />
      </th>
      {COLUMNS.map((column) => (
        <td key={column.key} className={cn(BODY_CELL, "whitespace-nowrap text-right tabular-nums", column.visibility)}>
          {cells[column.key]}
        </td>
      ))}
    </tr>
  );
};

interface CollectionsTableProps {
  rows: CollectionSummary[];
  period: CollectionPeriod;
  periodLabel: string;
  sort: CollectionSort;
  onSort: (sort: CollectionSort) => void;
  isLoading: boolean;
  /** Rows on screen belong to the previous period or sort order while the new ones load */
  isRefreshing: boolean;
}

export const CollectionsTable = ({
  rows,
  period,
  periodLabel,
  sort,
  onSort,
  isLoading,
  isRefreshing,
}: CollectionsTableProps) => {
  const preview = useCollectionPreview();

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full border-collapse text-sm" aria-busy={isLoading || isRefreshing}>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cn(HEADER_CELL, "text-left")}>
              Collection
            </th>
            {COLUMNS.map((column) => {
              const isActive = column.sort !== undefined && column.sort === sort;
              const label = (
                <>
                  {column.label}
                  {/* On phones the period switcher right above the table already says it */}
                  {column.periodic && <span className="hidden sm:inline"> {periodLabel}</span>}
                </>
              );

              return (
                <th
                  key={column.key}
                  scope="col"
                  title={column.title}
                  // The API ranks from the highest value down only
                  aria-sort={isActive ? "descending" : undefined}
                  className={cn(HEADER_CELL, "whitespace-nowrap text-right", column.visibility)}
                >
                  {column.sort ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.sort!)}
                      className={cn(
                        "inline-flex items-center justify-end gap-1 rounded uppercase tracking-wider transition-colors hover:text-foreground",
                        isActive && "text-foreground",
                      )}
                    >
                      {isActive && <ArrowDown className="h-3 w-3" aria-hidden="true" />}
                      {label}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className={cn("transition-opacity duration-200", isRefreshing && "opacity-50")}>
          {isLoading
            ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <tr key={index} className="border-b border-border/50 last:border-0">
                  <td className={BODY_CELL}>
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                      <Skeleton className="h-4 w-28 md:w-40" />
                    </div>
                  </td>
                  {COLUMNS.map((column) => (
                    <td key={column.key} className={cn(BODY_CELL, column.visibility)}>
                      <CellSkeleton />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <CollectionRow key={row.slug} collection={row} period={period} previewHandlers={preview.rowHandlers(row)} />
              ))}
        </tbody>
      </table>
      {preview.card}
    </div>
  );
};
