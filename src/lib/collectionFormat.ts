import type { Amount } from "@/lib/opensea";

export const EMPTY = "—";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

const significant = (value: number, digits: number) =>
  new Intl.NumberFormat("en-US", { maximumSignificantDigits: digits }).format(value);

// 84.1K · 3,668 · 25.51 · 0.137
const formatNumber = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 10_000) return compact.format(value);
  if (abs >= 1_000) return Math.round(value).toLocaleString("en-US");
  return significant(value, abs >= 1 ? 4 : 3);
};

/** 84.1K ETH · 3,668 ETH · 25.51 ETH · 0.137 ETH */
export const formatAmount = (amount?: Amount) =>
  amount ? `${formatNumber(amount.value)} ${amount.symbol}`.trim() : EMPTY;

/** $84.1K · $3,668 · $25.51 */
export const formatUsd = (value?: number) => (value === undefined ? EMPTY : `$${formatNumber(value)}`);

export const formatCount = (value?: number) => (value === undefined ? EMPTY : value.toLocaleString("en-US"));

/** One decimal under 10%, whole numbers above: 0.5% · 7.2% · 10% */
export const roundPercent = (percent: number) =>
  Math.abs(percent) >= 10 ? Math.round(percent) : Math.round(percent * 10) / 10;

/** A share of a collection: 15.6% · 2.9% · <0.1% */
export const formatShare = (percent: number) => (percent < 0.1 ? "<0.1%" : `${Math.round(percent * 10) / 10}%`);

/** "Nov 28, 2026, 10:14 PM", in the visitor's time zone */
export const formatMoment = (timestampMs: number) =>
  new Date(timestampMs).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** 0xbc4ca0ed…f13d → 0xbc4c…f13d */
export const shortenAddress = (address: string) =>
  address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;

const TIME_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });

/** "5 min. ago" · "3 hr. ago" · "2 days ago" */
export const timeAgo = (timestampMs: number) => {
  const elapsed = Date.now() - timestampMs;
  for (const [unit, size] of TIME_UNITS) {
    if (elapsed >= size) return relativeTime.format(-Math.floor(elapsed / size), unit);
  }
  return "just now";
};
