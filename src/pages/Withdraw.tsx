
import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { RadioGroup } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Loader2, AlertCircle, CheckCircle2, ExternalLink } from "lucide-react";
import { Panel } from "@/components/profile/Panel";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { fetchExchangeRate } from "@/utils/exchangeRate";
import { formatUsd, trimDecimals } from "@/lib/walletFormat";

type CurrencyType = 'eth' | 'usdt';

const FEE_PERCENT = 2;
const SUPPORT_URL = "https://t.me/purenftsupport";

// What the page tells the user about each currency. The address patterns are the
// same ones the submit handler checks, so the hint under the field never disagrees with it.
const CURRENCIES: Record<CurrencyType, {
  label: string;
  name: string;
  network: string;
  addressHint: string;
  addressPattern: RegExp;
  placeholder: string;
}> = {
  eth: {
    label: "ETH",
    name: "Ethereum",
    network: "Ethereum network (ERC-20)",
    addressHint: "An Ethereum address starts with 0x and is 42 characters long.",
    addressPattern: /^0x[a-fA-F0-9]{40}$/,
    placeholder: "0x...",
  },
  usdt: {
    label: "USDT",
    name: "Tether",
    network: "TRON network (TRC-20)",
    addressHint: "A TRC-20 address starts with T and is 34 characters long.",
    addressPattern: /^T[a-zA-Z0-9]{33}$/,
    placeholder: "T...",
  },
};

const submitClass =
  "btn-brand h-11 shrink-0 rounded-full px-6 font-semibold disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none";

const Withdraw = () => {
  const navigate = useNavigate();
  const { user } = useSecureAuth();
  const { toast } = useToast();
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawWalletAddress, setWithdrawWalletAddress] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [userData, setUserData] = useState<{balance: string; usdt_balance: string} | null>(null);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyType>('eth');

  const { data: ethRate = null } = useQuery({
    queryKey: ["eth-usd-rate"],
    queryFn: fetchExchangeRate,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    const prev = document.title;
    document.title = "Withdraw — PureNFT";
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    const fetchUserData = async () => {
      if (!user?.id) return;

      try {
        setIsLoadingBalance(true);
        const { data: profileData, error } = await supabase
          .from('profiles')
          .select('balance, usdt_balance')
          .eq('user_id', user.id)
          .single();

        if (error) throw error;

        setUserData({
          balance: profileData?.balance?.toString() || "0.0",
          usdt_balance: profileData?.usdt_balance?.toString() || "0.0"
        });
      } catch (error) {
        console.error("Error fetching user data:", error);
        toast({
          title: "Error",
          description: "Failed to fetch balance data",
          variant: "destructive"
        });
      } finally {
        setIsLoadingBalance(false);
      }
    };

    fetchUserData();
  }, [user, toast]);

  const currentBalance = selectedCurrency === 'eth' ? userData?.balance : userData?.usdt_balance;
  const currencyLabel = selectedCurrency === 'eth' ? 'ETH' : 'USDT';

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const withdrawAmountNum = parseFloat(withdrawAmount);
    const balanceNum = parseFloat(currentBalance || "0");

    if (withdrawAmountNum <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid amount greater than 0",
        variant: "destructive"
      });
      return;
    }

    if (withdrawAmountNum > balanceNum) {
      toast({
        title: "Insufficient funds",
        description: `Your balance (${balanceNum} ${currencyLabel}) is less than the requested withdrawal amount`,
        variant: "destructive"
      });
      return;
    }

    if (!withdrawWalletAddress) {
      toast({
        title: "Error",
        description: "Please enter a wallet address for the withdrawal",
        variant: "destructive"
      });
      return;
    }

    if (selectedCurrency === 'eth') {
      if (!withdrawWalletAddress.match(/^0x[a-fA-F0-9]{40}$/)) {
        toast({
          title: "Invalid wallet address",
          description: "Please enter a valid Ethereum wallet address",
          variant: "destructive"
        });
        return;
      }
    } else {
      if (!withdrawWalletAddress.match(/^T[a-zA-Z0-9]{33}$/)) {
        toast({
          title: "Invalid wallet address",
          description: "Please enter a valid USDT (TRC-20) wallet address",
          variant: "destructive"
        });
        return;
      }
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase
        .from('transactions')
        .insert([{
          user_id: user?.id,
          type: 'withdraw',
          amount: withdrawAmountNum,
          status: 'pending',
          item: withdrawWalletAddress,
          currency_type: selectedCurrency
        }]);

      if (error) throw error;

      toast({
        title: "Withdrawal Requested",
        description: `Your withdrawal request for ${withdrawAmount} ${currencyLabel} has been submitted`,
        variant: "default"
      });

      navigate('/profile');
    } catch (error) {
      console.error("Error submitting withdrawal:", error);
      toast({
        title: "Error",
        description: "Failed to process withdrawal. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const calculateFee = (amount: string) => {
    const amountNum = parseFloat(amount) || 0;
    return (amountNum * 0.02).toFixed(4);
  };

  const calculateReceiveAmount = (amount: string) => {
    const amountNum = parseFloat(amount) || 0;
    const feeAmount = amountNum * 0.02;
    return (amountNum - feeAmount).toFixed(4);
  };

  const handleSelectCurrency = (currency: CurrencyType) => {
    setSelectedCurrency(currency);
    setWithdrawAmount("");
    setWithdrawWalletAddress("");
  };

  // Everything below only describes the form as the user fills it in.
  // What is accepted is still decided by handleWithdraw.
  const currency = CURRENCIES[selectedCurrency];
  const formatBalance = (which: CurrencyType) =>
    which === 'eth'
      ? trimDecimals(userData?.balance)
      : Number(userData?.usdt_balance || 0).toFixed(2);

  const amountValue = parseFloat(withdrawAmount);
  const hasAmount = withdrawAmount !== "" && amountValue > 0;
  const exceedsBalance = hasAmount && !!userData && amountValue > parseFloat(currentBalance || "0");

  const hasAddress = withdrawWalletAddress !== "";
  const addressLooksValid = currency.addressPattern.test(withdrawWalletAddress);

  const receiveEstimate =
    hasAmount && selectedCurrency === 'eth' && ethRate !== null
      ? formatUsd(parseFloat(calculateReceiveAmount(withdrawAmount)) * ethRate)
      : null;

  return (
    <div className="relative min-h-screen">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px]"
        style={{ background: "radial-gradient(50% 100% at 20% 0%, hsl(263 84% 74% / 0.10), transparent 70%)" }}
      />

      <div className="container relative mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 md:pt-12">
        <Button
          variant="ghost"
          onClick={() => navigate('/profile')}
          className="mb-6 flex items-center gap-2 pl-0 text-muted-foreground transition-colors hover:bg-transparent hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to profile
        </Button>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <Panel
            title="Withdraw"
            description="Send ETH or USDT from your available balance to your own wallet"
            footer={
              <>
                <p className="text-sm text-muted-foreground">
                  Requests are processed manually and may take up to 24 hours
                </p>
                <Button type="submit" form="withdraw-form" disabled={isLoading} className={submitClass}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    "Request withdrawal"
                  )}
                </Button>
              </>
            }
          >
            <form id="withdraw-form" onSubmit={handleWithdraw} className="space-y-8">
              {/* Currency */}
              <div>
                <p id="withdraw-currency-label" className="text-sm font-medium text-foreground">Currency</p>
                {isLoadingBalance ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2" aria-busy="true">
                    <Skeleton className="h-[74px] rounded-xl" />
                    <Skeleton className="h-[74px] rounded-xl" />
                  </div>
                ) : userData ? (
                  <RadioGroup
                    value={selectedCurrency}
                    onValueChange={(value) => handleSelectCurrency(value as CurrencyType)}
                    aria-labelledby="withdraw-currency-label"
                    className="mt-3 grid gap-3 sm:grid-cols-2"
                  >
                    {(Object.keys(CURRENCIES) as CurrencyType[]).map((key) => {
                      const option = CURRENCIES[key];
                      const selected = selectedCurrency === key;

                      return (
                        <label
                          key={key}
                          htmlFor={`withdraw-currency-${key}`}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                            selected ? "border-primary/60 bg-primary/5" : "border-border hover:border-primary/30"
                          }`}
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden="true">
                            {key === 'eth' ? (
                              <img src="/lovable-uploads/7dcd0dff-e904-44df-813e-caf5a6160621.png" alt="" className="h-6 w-6" />
                            ) : (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-usdt text-xs font-bold text-white">$</span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium text-foreground">{option.label}</span>
                            <span className="block truncate text-sm tabular-nums text-muted-foreground">
                              {formatBalance(key)} available
                            </span>
                          </span>
                          {/* The site makes every button at least 42px on phones, so the button is the
                              tap target and the 16px ring is drawn inside it. */}
                          <RadioGroupPrimitive.Item
                            value={key}
                            id={`withdraw-currency-${key}`}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                          >
                            <span className="flex h-4 w-4 items-center justify-center rounded-full border border-primary">
                              <RadioGroupPrimitive.Indicator className="h-2 w-2 rounded-full bg-primary" />
                            </span>
                          </RadioGroupPrimitive.Item>
                        </label>
                      );
                    })}
                  </RadioGroup>
                ) : (
                  <p className="mt-3 flex items-center gap-2 rounded-xl border border-border p-4 text-sm text-muted-foreground" role="alert">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                    Failed to load balance. Reload the page to try again.
                  </p>
                )}
              </div>

              {/* Amount */}
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="withdraw-amount" className="text-sm font-medium text-foreground">
                    Amount
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                    onClick={() => userData && setWithdrawAmount(currentBalance || "0")}
                  >
                    Use max
                  </Button>
                </div>
                <div className="relative mt-2">
                  <Input
                    id="withdraw-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.0001"
                    min="0.0001"
                    value={withdrawAmount}
                    onChange={e => setWithdrawAmount(e.target.value)}
                    placeholder="0.00"
                    aria-invalid={exceedsBalance}
                    aria-describedby="withdraw-amount-hint"
                    className="h-12 pr-16 text-base tabular-nums md:text-base"
                  />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                    {currencyLabel}
                  </span>
                </div>
                {exceedsBalance ? (
                  <p id="withdraw-amount-hint" className="mt-2 flex items-start gap-2 text-sm text-red-400" role="alert">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    This is more than your available {formatBalance(selectedCurrency)} {currency.label}.
                  </p>
                ) : (
                  <p id="withdraw-amount-hint" className="mt-2 text-sm text-muted-foreground">
                    Only your available balance can be withdrawn. Funds on hold or reserved in bids are not included.
                  </p>
                )}
              </div>

              {/* Destination */}
              <div>
                <label htmlFor="withdraw-address" className="text-sm font-medium text-foreground">
                  Your {currency.label} address
                </label>
                <p className="mt-1 text-sm text-muted-foreground">Sent on the {currency.network}</p>
                <Input
                  id="withdraw-address"
                  type="text"
                  value={withdrawWalletAddress}
                  onChange={e => setWithdrawWalletAddress(e.target.value)}
                  placeholder={currency.placeholder}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={hasAddress && !addressLooksValid}
                  aria-describedby="withdraw-address-hint"
                  className="mt-2 h-12 font-mono text-sm"
                />
                <p
                  id="withdraw-address-hint"
                  className={`mt-2 flex items-start gap-2 text-sm ${
                    !hasAddress ? "text-muted-foreground" : addressLooksValid ? "text-accent" : "text-red-400"
                  }`}
                >
                  {hasAddress && (addressLooksValid ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ))}
                  <span>
                    {!hasAddress
                      ? currency.addressHint
                      : addressLooksValid
                        ? "The format is right. Check every character: a withdrawal sent to a wrong address cannot be reversed."
                        : `This does not look right. ${currency.addressHint}`}
                  </span>
                </p>
              </div>

              {/* Summary */}
              <dl className="divide-y divide-border border-t border-border text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">You withdraw</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {hasAmount ? `${withdrawAmount} ${currencyLabel}` : "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">Fee ({FEE_PERCENT}%)</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {hasAmount ? `${calculateFee(withdrawAmount)} ${currencyLabel}` : "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 pt-4">
                  <dt className="font-medium text-foreground">You receive</dt>
                  <dd className="text-right">
                    <span className="font-display text-xl font-semibold tabular-nums text-foreground">
                      {hasAmount ? `${calculateReceiveAmount(withdrawAmount)} ${currencyLabel}` : "—"}
                    </span>
                    {receiveEstimate && (
                      <span className="block text-sm tabular-nums text-muted-foreground">≈ {receiveEstimate}</span>
                    )}
                  </dd>
                </div>
              </dl>
            </form>
          </Panel>

          <aside className="space-y-6">
            <Panel title="What happens next">
              <ol className="space-y-5 text-sm">
                {[
                  ["Your request is recorded", "It appears in your transaction history with the status Pending."],
                  ["The team reviews it", "Withdrawals are processed manually. This may take up to 24 hours."],
                  ["The funds are sent", `They go to the address you entered, minus the ${FEE_PERCENT}% fee.`],
                ].map(([title, text], index) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold tabular-nums text-primary">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-medium text-foreground">{title}</p>
                      <p className="mt-0.5 leading-relaxed text-muted-foreground">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>

            <Panel title="Good to know">
              <dl className="space-y-4 text-sm">
                <div>
                  <dt className="font-medium text-foreground">Fee</dt>
                  <dd className="mt-0.5 leading-relaxed text-muted-foreground">{FEE_PERCENT}% of the amount you withdraw</dd>
                </div>
                <div>
                  <dt className="font-medium text-foreground">Networks</dt>
                  <dd className="mt-0.5 leading-relaxed text-muted-foreground">
                    ETH goes out on the {CURRENCIES.eth.network}, USDT on the {CURRENCIES.usdt.network}.
                    An address on another network will not receive the funds.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-foreground">Tracking</dt>
                  <dd className="mt-0.5 leading-relaxed text-muted-foreground">
                    Follow the request in the Wallet tab of your{" "}
                    <Link to="/profile" className="text-primary underline hover:text-primary/80">profile</Link>.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-foreground">Need help?</dt>
                  <dd className="mt-0.5 leading-relaxed text-muted-foreground">
                    <a
                      href={SUPPORT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary underline hover:text-primary/80"
                    >
                      Message support on Telegram
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
              </dl>
            </Panel>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default Withdraw;
