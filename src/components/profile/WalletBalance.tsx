
import React from "react";
import { Button } from "@/components/ui/button";
import { Wallet, LockIcon, ArrowRightLeft, CalendarClock, ChevronDown } from "lucide-react";
import type { UserData, FrozenBalanceInfo, Transaction } from "@/types/user";
import type { WalletSummary } from "@/hooks/useWallet";
import { formatEth, HOLD_DAYS } from "@/lib/bids";
import { daysLeftLabel, formatSlashDate, formatUsd, trimDecimals } from "@/lib/walletFormat";

interface WalletBalanceProps {
  userData: UserData | null;
  frozenBalanceDetails: FrozenBalanceInfo[];
  showFrozenDetails: boolean;
  setShowFrozenDetails: (show: boolean) => void;
  setIsExchangeDialogOpen: (open: boolean) => void;
  setExchangeType: (type: 'regular' | 'frozen') => void;
  summary: WalletSummary;
  /** Loaded transactions, used to tell which currency a held sale is in. */
  transactions: Transaction[];
}

const AssetRow = ({
  icon,
  name,
  symbol,
  amount,
  estimate,
  tone = "default",
}: {
  icon: React.ReactNode;
  name: string;
  symbol: string;
  amount: string;
  /** Dollar value of the amount, when it is known and worth showing. */
  estimate?: string | null;
  tone?: "default" | "hold";
}) => (
  <div className="flex items-center justify-between gap-4 py-4">
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">{icon}</span>
      <div>
        <p className="font-medium text-foreground">{symbol}</p>
        <p className="text-sm text-muted-foreground">{name}</p>
      </div>
    </div>
    <div className="text-right">
      <p
        className={`font-display text-xl font-semibold tabular-nums ${
          Number(amount) === 0 ? "text-muted-foreground" : tone === "hold" ? "text-orange-400" : "text-foreground"
        }`}
      >
        {amount}
      </p>
      {estimate && <p className="text-sm tabular-nums text-muted-foreground">≈ {estimate}</p>}
    </div>
  </div>
);

/** What the wallet is made of, drawn to scale. Shown only when there is more than one part. */
const Composition = ({ usd }: { usd: NonNullable<WalletSummary["usd"]> }) => {
  const parts = [
    { label: "Available", value: usd.available, color: "bg-primary" },
    { label: "On hold", value: usd.hold, color: "bg-orange-400" },
    { label: "In bids", value: usd.bids, color: "bg-sky-400" },
  ].filter((part) => part.value > 0);

  if (parts.length < 2) return null;

  return (
    <div className="mb-7">
      <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`Wallet composition: ${parts.map((part) => `${part.label} ${formatUsd(part.value)}`).join(", ")}`}
      >
        {parts.map((part) => (
          <span
            key={part.label}
            className={`h-full min-w-1 basis-0 ${part.color}`}
            style={{ flexGrow: part.value }}
          />
        ))}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        {parts.map((part) => (
          <div key={part.label} className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${part.color}`} aria-hidden="true" />
            <dt className="text-muted-foreground">{part.label}</dt>
            <dd className="font-medium tabular-nums text-foreground">{formatUsd(part.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export const WalletBalance = ({
  userData,
  frozenBalanceDetails,
  showFrozenDetails,
  setShowFrozenDetails,
  setIsExchangeDialogOpen,
  setExchangeType,
  summary,
  transactions
}: WalletBalanceProps) => {
  const handleRegularExchange = () => {
    setExchangeType('regular');
    setIsExchangeDialogOpen(true);
  };

  const handleFrozenExchange = () => {
    setExchangeType('frozen');
    setIsExchangeDialogOpen(true);
  };

  const availableEth = Number(userData?.balance || 0);
  const holdEth = Number(userData?.frozen_balance || 0);
  const holdUsdt = Number(userData?.frozen_usdt_balance || 0);
  const hasHold = holdEth > 0 || holdUsdt > 0;

  const ethEstimate = (amount: number) =>
    summary.rate !== null && amount > 0 ? formatUsd(amount * summary.rate) : null;

  // The release list carries no currency of its own: take it from the sale it belongs to,
  // and fall back to ETH only when no USDT is held at all.
  const currencyOfTransaction = new Map(transactions.map((transaction) => [transaction.id, transaction.currency_type]));
  const releaseAmount = (release: FrozenBalanceInfo) => {
    const currency =
      release.currency_type ??
      currencyOfTransaction.get(release.transaction_id) ??
      (holdUsdt > 0 ? null : "eth");

    if (currency === "usdt") return `${release.amount.toFixed(2)} USDT`;
    if (currency === "eth") return `${formatEth(release.amount)} ETH`;
    return formatEth(release.amount);
  };

  const nextRelease = frozenBalanceDetails[0];

  const usdtIcon = (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-usdt text-xs font-bold text-white">$</span>
  );

  return (
    <>
      {summary.usd && <Composition usd={summary.usd} />}

      <div className="grid gap-8 md:grid-cols-2 md:gap-0 md:divide-x md:divide-border">
        {/* Available Balance */}
        <div className="md:pr-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                Available
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">Ready to spend, bid or withdraw</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-primary hover:bg-primary/10 hover:text-primary"
              onClick={handleRegularExchange}
              aria-label="Exchange currencies"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Exchange
            </Button>
          </div>
          <div className="mt-2 divide-y divide-border">
            <AssetRow
              icon={<img src="/lovable-uploads/7dcd0dff-e904-44df-813e-caf5a6160621.png" alt="" className="h-6 w-6" />}
              name="Ethereum"
              symbol="ETH"
              amount={trimDecimals(userData?.balance)}
              estimate={ethEstimate(availableEth)}
            />
            <AssetRow
              icon={usdtIcon}
              name="Tether"
              symbol="USDT"
              amount={Number(userData?.usdt_balance || 0).toFixed(2)}
            />
          </div>
        </div>

        {/* Hold Balance */}
        <div className="md:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <LockIcon className="h-4 w-4 text-orange-400" aria-hidden="true" />
                On hold
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Sale proceeds, released {HOLD_DAYS} days after each sale
              </p>
            </div>
            {hasHold && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-orange-400 hover:bg-orange-500/10 hover:text-orange-300"
                onClick={handleFrozenExchange}
                aria-label="Exchange funds on hold"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Exchange
              </Button>
            )}
          </div>

          {hasHold ? (
            <>
              <div className="mt-2 divide-y divide-border">
                <AssetRow
                  icon={<img alt="" className="h-6 w-6" src="/lovable-uploads/7d7924fa-23c2-468e-b4e6-439e242022e9.png" />}
                  name="Ethereum"
                  symbol="ETH"
                  amount={trimDecimals(userData?.frozen_balance)}
                  estimate={ethEstimate(holdEth)}
                  tone="hold"
                />
                <AssetRow
                  icon={usdtIcon}
                  name="Tether"
                  symbol="USDT"
                  amount={holdUsdt.toFixed(2)}
                  tone="hold"
                />
              </div>

              {nextRelease && (
                <div className="mt-2 rounded-xl bg-orange-500/5 p-4 ring-1 ring-inset ring-orange-500/15">
                  <div className="flex items-start gap-2.5">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Next release {daysLeftLabel(nextRelease.days_left)}
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {releaseAmount(nextRelease)} moves to Available on {formatSlashDate(nextRelease.unfreeze_date)}
                      </p>
                    </div>
                  </div>

                  {frozenBalanceDetails.length > 1 && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-2 mt-2 h-8 gap-1 rounded-full px-3 text-orange-300 hover:bg-orange-500/10 hover:text-orange-200"
                        onClick={() => setShowFrozenDetails(!showFrozenDetails)}
                        aria-expanded={showFrozenDetails}
                      >
                        {showFrozenDetails ? "Hide schedule" : `Show all ${frozenBalanceDetails.length} releases`}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${showFrozenDetails ? "rotate-180" : ""}`}
                          aria-hidden="true"
                        />
                      </Button>

                      {showFrozenDetails && (
                        <ul className="mt-2 max-h-[180px] space-y-2.5 overflow-y-auto border-t border-orange-500/15 pt-3">
                          {frozenBalanceDetails.map((release) => (
                            <li key={release.transaction_id} className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="text-muted-foreground">
                                <span className="text-foreground">{formatSlashDate(release.unfreeze_date)}</span>
                                {" · "}
                                {daysLeftLabel(release.days_left)}
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums text-orange-400">
                                {releaseAmount(release)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="mt-4 max-w-prose text-sm leading-relaxed text-muted-foreground">
              Nothing on hold right now. When you sell an NFT, the proceeds wait here
              for {HOLD_DAYS} days and then move to Available on their own.
            </p>
          )}
        </div>
      </div>
    </>
  );
};
