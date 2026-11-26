import { TransactionHistory } from "./TransactionHistory";
import { WalletBalance } from "./WalletBalance";
import { TransactionButtons } from "./TransactionButtons";
import { MyBids } from "./MyBids";
import { Panel } from "./Panel";
import { useWalletSummary } from "@/hooks/useWallet";
import { formatUsd } from "@/lib/walletFormat";
import type { UserData, Transaction, FrozenBalanceInfo } from "@/types/user";

interface WalletTabProps {
  userData: UserData | null;
  frozenBalanceDetails: FrozenBalanceInfo[];
  showFrozenDetails: boolean;
  setShowFrozenDetails: (show: boolean) => void;
  setIsExchangeDialogOpen: (open: boolean) => void;
  transactions: Transaction[];
  setExchangeType: (type: 'regular' | 'frozen') => void;
  onLoadMore?: () => void;
  isFetchingNext?: boolean;
  hasMore?: boolean;
  /** Called when a cancelled bid returned its reserve, so the balances need a reload. */
  onBalanceChanged?: () => void;
}

export const WalletTab = ({
  userData,
  frozenBalanceDetails,
  showFrozenDetails,
  setShowFrozenDetails,
  setIsExchangeDialogOpen,
  transactions,
  setExchangeType,
  onLoadMore,
  isFetchingNext,
  hasMore,
  onBalanceChanged
}: WalletTabProps) => {
  const summary = useWalletSummary(userData);

  // Without a rate there is no dollar estimate, only the balances themselves
  const description = !summary.usd
    ? "Your balances in ETH and USDT"
    : summary.usd.total > 0
      ? `Estimated total ${formatUsd(summary.usd.total)} at 1 ETH ≈ ${formatUsd(summary.rate ?? 0)}`
      : "Your wallet is empty. Deposit ETH to start buying and bidding.";

  return (
    <div className="space-y-6">
      <Panel title="Wallet" description={description} actions={<TransactionButtons />}>
        <WalletBalance
          userData={userData}
          frozenBalanceDetails={frozenBalanceDetails}
          showFrozenDetails={showFrozenDetails}
          setShowFrozenDetails={setShowFrozenDetails}
          setIsExchangeDialogOpen={setIsExchangeDialogOpen}
          setExchangeType={setExchangeType}
          summary={summary}
          transactions={transactions}
        />
      </Panel>

      <MyBids userId={userData?.id} onBalanceChanged={onBalanceChanged} />

      <TransactionHistory
        transactions={transactions}
        onLoadMore={onLoadMore}
        isFetchingNext={isFetchingNext}
        hasMore={hasMore}
      />
    </div>
  );
};
