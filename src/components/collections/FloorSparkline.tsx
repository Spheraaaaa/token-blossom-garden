import { cn } from "@/lib/utils";

export type Trend = "up" | "down" | "flat";

const WIDTH = 72;
const HEIGHT = 24;
const PADDING = 2;

const TREND_COLOR: Record<Trend, string> = {
  up: "text-emerald-400",
  down: "text-rose-400",
  flat: "text-muted-foreground",
};

interface FloorSparklineProps {
  values: number[];
  trend: Trend;
}

// Decorative: the floor change column next to it carries the same information as text
export const FloorSparkline = ({ values, trend }: FloorSparklineProps) => {
  if (values.length < 2) {
    return <span className="text-muted-foreground">—</span>;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const step = (WIDTH - PADDING * 2) / (values.length - 1);

  const points = values
    .map((value, index) => {
      const x = PADDING + index * step;
      // A floor that never moved is drawn as a line through the middle
      const y = range === 0 ? HEIGHT / 2 : PADDING + (1 - (value - min) / range) * (HEIGHT - PADDING * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      aria-hidden="true"
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={cn("inline-block", TREND_COLOR[trend])}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
