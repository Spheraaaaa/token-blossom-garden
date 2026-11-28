import { EMPTY, roundPercent } from "@/lib/collectionFormat";
import { cn } from "@/lib/utils";

/** How far a floor price moved over a period: ▲ 2.9% · ▼ 0.5% · 0% */
export const FloorChange = ({ percent }: { percent?: number }) => {
  if (percent === undefined) return <span className="text-muted-foreground">{EMPTY}</span>;

  const rounded = roundPercent(percent);
  if (rounded === 0) return <span className="text-muted-foreground">0%</span>;

  const isUp = rounded > 0;
  return (
    <span className={cn("inline-flex items-center gap-1", isUp ? "text-emerald-400" : "text-rose-400")}>
      <span aria-hidden="true" className="text-[0.55em]">
        {isUp ? "▲" : "▼"}
      </span>
      <span className="sr-only">{isUp ? "Up" : "Down"}</span>
      {Math.abs(rounded)}%
    </span>
  );
};
