import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { QRCodeSVG } from "qrcode.react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { ArrowLeft, Loader2, AlertCircle, CheckCircle2, Copy, Check, FlaskConical } from "lucide-react";
import { Panel } from "@/components/profile/Panel";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { useToast } from "@/hooks/use-toast";
import { copyText } from "@/lib/clipboard";
import { notifications, notifyFailure } from "@/utils/notifications";
import { supabase } from "@/lib/supabase";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { DEPOSIT_NETWORKS, type DepositNetworkKey } from "@/config/wallets";
import { useDepositAddresses } from "@/hooks/useDepositAddresses";

const submitClass =
  "btn-brand h-11 shrink-0 rounded-full px-6 font-semibold disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none";

const Deposit = () => {
  const navigate = useNavigate();
  const { user } = useSecureAuth();
  const { toast } = useToast();
  const [selectedNetwork, setSelectedNetwork] = useState<DepositNetworkKey>("eth");
  const [transactionHash, setTransactionHash] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const network = DEPOSIT_NETWORKS[selectedNetwork];
  // null until the database has said which address this account deposits to
  const { addresses } = useDepositAddresses(user?.id);
  const address = addresses ? addresses[selectedNetwork] : null;

  useEffect(() => {
    const prev = document.title;
    document.title = "Deposit — PureNFT";
    return () => { document.title = prev; };
  }, []);

  const handleSelectNetwork = (key: DepositNetworkKey) => {
    setSelectedNetwork(key);
    setTransactionHash("");
    setCopied(false);
  };

  const validateHash = (hash: string) => {
    if (hash.length < 10) {
      toast({
        variant: "destructive",
        title: "Check the transaction hash",
        description: "This is too short to be a transaction hash. Paste the full hash from your wallet."
      });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!address || !validateHash(transactionHash)) {
      return;
    }

    setIsSubmitting(true);

    try {
      // The addresses are shared by all users, so the hash is what ties a transfer to
      // this account. The page does not know how much was sent: the amount is filled
      // in from the transaction itself when the deposit is confirmed.
      const { error } = await supabase
        .from('transactions')
        .insert([{
          user_id: user?.id,
          type: 'deposit',
          amount: 0,
          status: 'pending',
          wallet_address: address,
          hash: transactionHash,
          currency_type: network.currency
        }]);

      if (error) throw error;

      toast({
        title: "Deposit submitted",
        description: `Your ${network.asset} transfer was sent for confirmation`,
        variant: "default"
      });

      navigate('/profile');
    } catch (error) {
      console.error("Error processing deposit:", error);
      notifyFailure("Deposit not submitted", "The deposit wasn't recorded. Please submit the hash again.", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = async () => {
    if (!address) return;
    if (!(await copyText(address))) {
      notifications.error.copyFailed(address);
      return;
    }
    setCopied(true);
    toast({
      title: "Address copied",
      description: "You can now paste it into your wallet.",
      variant: "success"
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const hasHash = transactionHash !== "";
  const hashLooksValid = network.hashPattern.test(transactionHash);

  return (
    <div className="relative min-h-screen">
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
            title="Deposit"
          >
            <form id="deposit-form" onSubmit={handleSubmit} className="space-y-8">
              {/* Network */}
              <div>
                <p id="deposit-network-label" className="text-sm font-medium text-foreground">What you are sending</p>
                <RadioGroup
                  value={selectedNetwork}
                  onValueChange={(value) => handleSelectNetwork(value as DepositNetworkKey)}
                  aria-labelledby="deposit-network-label"
                  className="mt-3 grid gap-3 sm:grid-cols-2"
                >
                  {(Object.keys(DEPOSIT_NETWORKS) as DepositNetworkKey[]).map((key) => {
                    const option = DEPOSIT_NETWORKS[key];
                    const selected = selectedNetwork === key;

                    return (
                      <label
                        key={key}
                        htmlFor={`deposit-network-${key}`}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                          selected ? "border-primary/60 bg-primary/5" : "border-border hover:border-primary/30"
                        }`}
                      >
                        <TokenIcon token={key === "eth" ? "eth" : "usdt"} className="h-10 w-10" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-foreground">{option.asset}</span>
                          <span className="block text-sm text-muted-foreground">{option.network}</span>
                        </span>
                        {/* The site makes every button at least 42px on phones, so the button is the
                            tap target and the 16px ring is drawn inside it. */}
                        <RadioGroupPrimitive.Item
                          value={key}
                          id={`deposit-network-${key}`}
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
              </div>

              {/* Address */}
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                <div className="shrink-0 rounded-2xl bg-white p-3">
                  {address ? (
                    <QRCodeSVG
                      value={network.qrValue(address)}
                      size={168}
                      level="M"
                      bgColor="#ffffff"
                      fgColor="#0b1020"
                      title={`QR code of the ${network.asset} deposit address on the ${network.network}`}
                    />
                  ) : (
                    <div className="h-[168px] w-[168px] animate-pulse rounded-lg bg-slate-200" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 self-stretch">
                  <p className="text-sm font-medium text-foreground">
                    {network.asset} deposit address
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{network.network}</p>
                  {address ? (
                    <p className="mt-3 break-all font-mono text-base leading-relaxed text-foreground" data-testid="deposit-address">
                      {address}
                    </p>
                  ) : (
                    <p className="mt-3 text-base leading-relaxed text-muted-foreground" aria-live="polite">
                      Loading address…
                    </p>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={copyToClipboard}
                    disabled={!address}
                    className="mt-4 h-10 gap-2 rounded-full px-5"
                  >
                    {copied ? <Check className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy address"}
                  </Button>
                </div>
              </div>

              {/* Hash */}
            </form>
          </Panel>

          <aside className="space-y-6">
            <Panel title="How it works">
              <ol className="space-y-5 text-sm">
                {[
                  ["Send funds", `Scan the QR code or copy the address in a wallet set to the ${network.network}.`],
                  ["Wait for confirmation", "The request appears in your transaction history as Pending. The team checks the transaction and credits the amount it carries."],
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

          </aside>
        </div>
      </div>
    </div>
  );
};

export default Deposit;
