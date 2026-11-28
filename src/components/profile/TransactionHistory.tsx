import React, { useEffect, useRef } from "react";
import { Panel } from "./Panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ArrowUpRight, ArrowDownLeft, RotateCw, ShoppingCart, Tag } from "lucide-react";
import type { Transaction } from "@/types/user";
import { Spinner } from "@/components/ui/spinner";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { formatEth } from "@/lib/bids";
import { formatDateTime, formatSlashDate } from "@/lib/walletFormat";

const ON_HOLD = {
  variant: "outline" as const,
  className: "border-orange-500/30 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 hover:text-orange-400",
  text: "On hold"
};

const PENDING = {
  variant: "outline" as const,
  className: "border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 hover:text-blue-400",
  text: "Pending"
};

// Function to determine status color and text
const getStatusDetails = (status: string, isFrozen: boolean, isFrozenExchange: boolean, type: string) => {
  // For exchange transactions, check if it's pending first
  if (type === 'exchange' && status === 'pending') return PENDING;

  // A sale whose proceeds are still in the hold balance
  if (type === 'sale' && isFrozen) return ON_HOLD;

  // Held funds that are not being exchanged
  if (isFrozen && !isFrozenExchange) return ON_HOLD;

  // An exchange out of the hold balance is waiting to be processed, not held
  if (isFrozenExchange) return PENDING;

  switch (status) {
    case "completed":
      return {
        variant: "outline" as const,
        className: "border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 hover:text-green-400",
        text: "Completed"
      };
    case "pending":
      return PENDING;
    case "processing":
      return {
        variant: "outline" as const,
        className: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 hover:text-yellow-400",
        text: "Processing"
      };
    case "cancelled":
    case "failed":
      return {
        variant: "outline" as const,
        className: "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-400",
        text: status === "cancelled" ? "Cancelled" : "Failed"
      };
    default:
      return {
        variant: "outline" as const,
        className: "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary",
        text: status.charAt(0).toUpperCase() + status.slice(1)
      };
  }
};

// Function to determine transaction type icon and label
const getTypeDetails = (type: string) => {
  switch (type) {
    case "deposit":
      return {
        icon: <ArrowDownLeft className="h-4 w-4" />,
        label: "Deposit",
        className: "text-green-400 bg-green-500/10"
      };
    case "withdraw":
      return {
        icon: <ArrowUpRight className="h-4 w-4" />,
        label: "Withdrawal",
        className: "text-red-400 bg-red-500/10"
      };
    case "exchange":
      return {
        icon: <RotateCw className="h-4 w-4" />,
        label: "Exchange",
        className: "text-blue-400 bg-blue-500/10"
      };
    case "purchase":
      return {
        icon: <ShoppingCart className="h-4 w-4" />,
        label: "Purchase",
        className: "text-primary bg-primary/10"
      };
    case "sale":
      return {
        icon: <Tag className="h-4 w-4" />,
        label: "Sale",
        className: "text-amber-400 bg-amber-500/10"
      };
    default:
      return {
        icon: <RotateCw className="h-4 w-4" />,
        label: type.charAt(0).toUpperCase() + type.slice(1),
        className: "text-gray-400 bg-gray-500/10"
      };
  }
};

interface TransactionHistoryProps {
  transactions: Transaction[];
  onLoadMore?: () => void;
  isFetchingNext?: boolean;
  hasMore?: boolean;
}
export const TransactionHistory = ({
  transactions,
  onLoadMore,
  isFetchingNext = false,
  hasMore = false
}: TransactionHistoryProps) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onLoadMore || !hasMore) return;
    const node = sentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !isFetchingNext) {
          onLoadMore();
        }
      },
      { root: null, rootMargin: "200px", threshold: 0 }
    );
    if (node) observer.observe(node);
    return () => {
      if (node) observer.unobserve(node);
      observer.disconnect();
    };
  }, [onLoadMore, hasMore, isFetchingNext]);

  if (!transactions || transactions.length === 0) {
    return (
      <Panel title="Transaction History">
        <div className="py-8 text-center">
          <p className="font-medium text-foreground">No transactions yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Deposits, withdrawals, purchases, sales and exchanges are listed here as they happen.
          </p>
        </div>
      </Panel>
    );
  }

  const headClass = "h-11 text-xs font-medium text-muted-foreground";
  const countLabel = `${transactions.length}${hasMore ? "+" : ""} ${transactions.length === 1 && !hasMore ? "transaction" : "transactions"}`;

  return (
    <Panel
      title="Transaction History"
      actions={
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium tabular-nums text-muted-foreground">
          {countLabel}
        </span>
      }
      bodyClassName="p-0 md:p-0"
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className={`${headClass} pl-5 md:pl-7`}>Transaction</TableHead>
              <TableHead className={`${headClass} pr-5 text-right sm:pr-4`}>Amount</TableHead>
              <TableHead className={`${headClass} hidden pr-5 text-right sm:table-cell md:pr-7`}>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map(transaction => {
              const typeDetails = getTypeDetails(transaction.type);
              const statusDetails = getStatusDetails(transaction.status, transaction.is_frozen || false, transaction.is_frozen_exchange || false, transaction.type);
              const isCredit = transaction.type === 'deposit' || transaction.type === 'sale';
              const isDebit = transaction.type === 'withdraw' || transaction.type === 'purchase';
              const isExchange = transaction.type === 'exchange';

              // currency_type names the currency of the amount, except for an exchange:
              // there the amount is what was given and currency_type is what is received.
              const named = transaction.currency_type === 'usdt' ? 'usdt' : 'eth';
              const unit = isExchange ? (named === 'usdt' ? 'eth' : 'usdt') : named;
              const amount = unit === 'usdt'
                ? parseFloat(transaction.amount).toFixed(2)
                : formatEth(transaction.amount);

              // A deposit is submitted with its hash only; the amount is filled in at confirmation
              const amountToBeConfirmed = transaction.type === 'deposit' && parseFloat(transaction.amount) === 0;

              const title = isExchange
                ? `${typeDetails.label} ${unit.toUpperCase()} to ${named.toUpperCase()}`
                : typeDetails.label;
              const when = formatDateTime(transaction.raw_created_at) ?? transaction.created_at;
              const heldUntil = statusDetails === ON_HOLD ? formatSlashDate(transaction.frozen_until) : null;

              const status = (
                <>
                  <Badge variant={statusDetails.variant} className={`rounded-full px-2.5 py-0.5 text-xs ${statusDetails.className}`}>
                    {statusDetails.text}
                  </Badge>
                  {heldUntil && <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">until {heldUntil}</p>}
                </>
              );

              return (
                <TableRow key={transaction.id} className="border-b border-border/60 transition-colors hover:bg-muted/40">
                  <TableCell className="py-3.5 pl-5 md:pl-7">
                    <div className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${typeDetails.className}`}>
                        {typeDetails.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{title}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">{when}</p>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="py-3.5 pr-5 text-right align-middle sm:pr-4">
                    {amountToBeConfirmed ? (
                      <p className="flex items-center justify-end gap-1.5 whitespace-nowrap text-sm font-medium text-muted-foreground">
                        <TokenIcon token={unit} title={unit.toUpperCase()} className="h-4 w-4" />
                        Amount to be confirmed
                      </p>
                    ) : (
                      <p
                        className={`flex items-center justify-end gap-1.5 whitespace-nowrap text-sm font-semibold tabular-nums ${
                          isCredit ? 'text-accent' : isDebit ? 'text-red-400' : 'text-foreground'
                        }`}
                      >
                        <span>
                          {isCredit ? '+' : isDebit ? '-' : ''}
                          {amount}
                        </span>
                        <TokenIcon token={unit} title={unit.toUpperCase()} className="h-4 w-4" />
                      </p>
                    )}
                    {/* On narrow screens the status sits under the amount instead of in its own column */}
                    <div className="mt-1.5 sm:hidden">{status}</div>
                  </TableCell>

                  <TableCell className="hidden py-3.5 pr-5 text-right sm:table-cell md:pr-7">
                    {status}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div ref={sentinelRef} className="h-px" />

      {isFetchingNext && (
        <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" />
          <span>Loading...</span>
        </div>
      )}

      {!hasMore && transactions.length > 0 && (
        <div className="py-4 text-center text-sm text-muted-foreground">End of history</div>
      )}
    </Panel>
  );
};
