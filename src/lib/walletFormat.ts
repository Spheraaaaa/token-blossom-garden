const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

export const formatUsd = (value: number) => usdFormatter.format(value);

const DATE_PARTS: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };

/** "11/12/2026" (day/month/year, the way the profile page stores it) becomes "11 Dec 2026". */
export const formatSlashDate = (value: string | null | undefined) => {
  if (!value) return null;
  const [day, month, year] = value.split("/").map(Number);
  if (!day || !month || !year) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", DATE_PARTS);
};

/** ISO timestamp becomes "26 Nov 2026". */
export const formatDate = (iso: string | null | undefined) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("en-GB", DATE_PARTS);
};

/** ISO timestamp becomes "26 Nov 2026, 14:05". */
export const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString("en-GB", { ...DATE_PARTS, hour: "2-digit", minute: "2-digit" });
};

export const daysLeftLabel = (days: number) => {
  const whole = Math.floor(days);
  if (whole <= 0) return "in less than a day";
  return whole === 1 ? "in 1 day" : `in ${whole} days`;
};

/** A balance as the database returns it, without trailing zeros and without a float round trip. */
export const trimDecimals = (amount: string | number | null | undefined) => {
  const text = String(amount ?? "0");
  if (!text.includes(".")) return text;
  const [whole, decimals = ""] = text.split(".");
  const trimmed = decimals.slice(0, 10).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
};
