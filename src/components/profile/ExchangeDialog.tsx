import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowDownUp, Loader2, LockIcon } from "lucide-react";
import type { UserData, Transaction } from "@/types/user";
import { TokenIcon, type TokenSymbol } from "@/components/icons/TokenIcon";
import { useExchange } from "@/hooks/useExchange";
import { trimDecimals } from "@/lib/walletFormat";

interface ExchangeDialogProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  userData: UserData | null;
  userId: string | undefined;
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  exchangeType?: 'regular' | 'frozen';
}

const usdtFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TokenChip = ({ token }: { token: TokenSymbol }) => (
  <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3.5 text-sm font-semibold text-foreground">
    <TokenIcon token={token} className="h-6 w-6" />
    {token.toUpperCase()}
  </span>
);

const fieldClass = "rounded-xl border bg-muted/40 p-4 transition-colors";
const amountClass = "min-w-0 flex-1 font-display text-2xl font-semibold tabular-nums sm:text-3xl";
const submitClass =
  "btn-brand h-12 w-full rounded-full text-base font-semibold disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none";

export const ExchangeDialog = ({
  isOpen,
  setIsOpen,
  userData,
  userId,
  setTransactions,
  exchangeType = 'regular'
}: ExchangeDialogProps) => {
  const {
    exchangeAmount,
    setExchangeAmount,
    exchangeDirection,
    estimatedResult,
    exchangeRate,
    reverseExchangeRate,
    isLoadingRate,
    fetchCurrentExchangeRate,
    toggleExchangeDirection,
    handleExchange
  } = useExchange({
    userData,
    userId,
    setTransactions,
    exchangeType
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Every opening starts clean: a fresh rate and no amount left over from the last time
  useEffect(() => {
    if (isOpen) {
      setExchangeAmount("");
      fetchCurrentExchangeRate();
    }
  }, [isOpen]);

  const isHold = exchangeType === 'frozen';
  const payToken: TokenSymbol = exchangeDirection === 'eth_to_usdt' ? 'eth' : 'usdt';
  const receiveToken: TokenSymbol = payToken === 'eth' ? 'usdt' : 'eth';

  const rawBalance = payToken === 'eth'
    ? (isHold ? userData?.frozen_balance : userData?.balance)
    : (isHold ? userData?.frozen_usdt_balance : userData?.usdt_balance);
  const balance = Number(rawBalance || 0);
  const balanceText = `${payToken === 'eth' ? trimDecimals(rawBalance) : balance.toFixed(2)} ${payToken.toUpperCase()}`;

  const amount = parseFloat(exchangeAmount);
  const hasAmount = Number.isFinite(amount) && amount > 0;
  const exceedsBalance = hasAmount && amount > balance;
  const canSubmit = hasAmount && !exceedsBalance && !isSubmitting;

  const rateKnown = exchangeRate !== null && reverseExchangeRate !== null;
  const receiveText = !rateKnown
    ? "—"
    : !estimatedResult
      ? "0"
      : receiveToken === 'usdt'
        ? usdtFormatter.format(estimatedResult)
        : String(parseFloat(estimatedResult.toFixed(6)));

  const onExchangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    const success = await handleExchange(e);
    setIsSubmitting(false);
    if (success) {
      setIsOpen(false);
    }
  };

  const submitLabel = !hasAmount
    ? "Enter an amount"
    : exceedsBalance
      ? `Not enough ${payToken.toUpperCase()}`
      : "Request exchange";

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      {/* A block, not the default grid: a grid track would grow to the amount input's intrinsic width */}
      <DialogContent className="block max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl border-border bg-card bg-none p-0 ring-0 backdrop-blur-none sm:max-w-[440px]">
        <DialogHeader className="space-y-0 px-5 pb-5 pr-16 pt-6 text-left sm:px-6 sm:pr-16">
          <div className="flex flex-wrap items-center gap-2.5">
            <DialogTitle className="font-display text-xl font-semibold leading-tight text-foreground">
              Exchange
            </DialogTitle>
            {isHold && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/10 px-2.5 py-1 text-xs font-medium text-orange-400 ring-1 ring-inset ring-orange-500/20">
                <LockIcon className="h-3 w-3" aria-hidden="true" />
                On hold
              </span>
            )}
          </div>
          <DialogDescription className="mt-1.5 text-sm text-muted-foreground">
            {isHold
              ? "Convert ETH and USDT held from your sales"
              : "Convert ETH and USDT in your available balance"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onExchangeSubmit} className="px-5 pb-6 sm:px-6" noValidate>
          {/* You pay */}
          <div
            className={`${fieldClass} ${
              exceedsBalance
                ? "border-red-500/60"
                : "border-border focus-within:border-primary/60"
            }`}
          >
            <div className="flex min-h-7 items-center justify-between gap-3">
              <label htmlFor="exchange-amount" className="text-sm font-medium text-muted-foreground">
                You pay
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-1.5 h-7 rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                onClick={() => setExchangeAmount(trimDecimals(rawBalance))}
                disabled={balance <= 0}
              >
                Use max
              </Button>
            </div>
            <div className="mt-1 flex items-center gap-3">
              <input
                id="exchange-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={exchangeAmount}
                onChange={e => setExchangeAmount(e.target.value)}
                placeholder="0"
                autoComplete="off"
                aria-invalid={exceedsBalance}
                aria-describedby="exchange-amount-hint"
                className={`${amountClass} bg-transparent text-foreground outline-none [appearance:textfield] placeholder:text-muted-foreground/50 focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
              />
              <TokenChip token={payToken} />
            </div>
            {exceedsBalance ? (
              <p id="exchange-amount-hint" className="mt-2 flex items-start gap-1.5 text-sm text-red-400" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                You have {balanceText} {isHold ? "on hold" : "available"}
              </p>
            ) : (
              <p id="exchange-amount-hint" className="mt-2 text-sm tabular-nums text-muted-foreground">
                {isHold ? "On hold" : "Available"}: {balanceText}
              </p>
            )}
          </div>

          {/* Switch direction: sits on the seam between the two fields */}
          <div className="relative z-10 -my-3.5 flex justify-center">
            <button
              type="button"
              onClick={toggleExchangeDirection}
              aria-label={`Switch direction. Now ${payToken.toUpperCase()} to ${receiveToken.toUpperCase()}`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground ring-4 ring-card transition-colors hover:border-primary/50 hover:text-primary"
            >
              <ArrowDownUp
                className={`h-4 w-4 transition-transform duration-300 ${payToken === 'usdt' ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* You receive */}
          <div className={`${fieldClass} border-border`}>
            <div className="flex min-h-7 items-center">
              <span id="exchange-receive-label" className="text-sm font-medium text-muted-foreground">
                You receive
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3">
              <output
                htmlFor="exchange-amount"
                aria-labelledby="exchange-receive-label"
                className={`${amountClass} truncate ${estimatedResult && rateKnown ? "text-foreground" : "text-muted-foreground/50"}`}
              >
                {receiveText}
              </output>
              <TokenChip token={receiveToken} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Estimate at the current rate</p>
          </div>

          <dl className="mt-5 divide-y divide-border border-y border-border text-sm">
            <div className="flex min-h-12 items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Rate</dt>
              <dd className="text-right font-medium tabular-nums text-foreground">
                {isLoadingRate ? (
                  <span className="inline-flex items-center gap-1.5 font-normal text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Loading
                  </span>
                ) : !rateKnown ? (
                  <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                    Unavailable right now
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-mr-2 h-7 rounded-full px-2.5 text-sm font-medium text-primary hover:bg-primary/10 hover:text-primary"
                      onClick={fetchCurrentExchangeRate}
                    >
                      Retry
                    </Button>
                  </span>
                ) : payToken === 'eth' ? (
                  `1 ETH ≈ ${usdtFormatter.format(exchangeRate)} USDT`
                ) : (
                  `1 USDT ≈ ${reverseExchangeRate.toFixed(6)} ETH`
                )}
              </dd>
            </div>
            <div className="flex min-h-12 items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Processing</dt>
              <dd className="text-right font-medium text-foreground">Manual, up to 24 hours</dd>
            </div>
          </dl>

          <Button type="submit" disabled={!canSubmit} className={`mt-5 ${submitClass}`}>
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                Sending request
              </>
            ) : (
              submitLabel
            )}
          </Button>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            The final rate may differ slightly from the estimate
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
};
