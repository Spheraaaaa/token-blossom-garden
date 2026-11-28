import React, { useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { copyText } from "@/lib/clipboard";
import { notifications } from "@/utils/notifications";
import type { UserData } from "@/types/user";
import { DEPOSIT_NETWORKS, type DepositNetworkKey } from "@/config/wallets";
import { useDepositAddresses } from "@/hooks/useDepositAddresses";
import { Panel } from "./Panel";

interface ProfileInfoProps {
  userData: UserData | null;
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-1.5 py-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center sm:gap-6">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="min-w-0 text-foreground">{children}</dd>
  </div>
);

const AddressValue = ({ address, network }: { address: string | null; network: string }) => {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const copy = async () => {
    if (!address) return;
    if (!(await copyText(address))) {
      notifications.error.copyFailed(address);
      return;
    }
    setCopied(true);
    toast({ title: "Address copied", description: `The ${network} address is in your clipboard.`, variant: "success" });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-background/60 py-1.5 pl-4 pr-1.5">
      {address ? (
        <code className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">{address}</code>
      ) : (
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">Loading address…</span>
      )}
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-lg hover:bg-primary/10 hover:text-primary"
              onClick={copy}
              disabled={!address}
              aria-label={`Copy ${network} address`}
            >
              {copied ? <Check className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{copied ? "Copied!" : "Copy address"}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
};

export const ProfileInfo = ({ userData }: ProfileInfoProps) => {
  const { addresses } = useDepositAddresses(userData?.id);

  return (
    <Panel title="Profile Information" bodyClassName="py-2">
      <dl className="divide-y divide-border">
        <Row label="Email">
          <span className="break-all">{userData?.email}</span>
        </Row>

        <Row label="Country">{userData?.country}</Row>

        {(Object.keys(DEPOSIT_NETWORKS) as DepositNetworkKey[]).map((key) => (
          <Row
            key={key}
            label={`PureNFT Deposit Address — ${DEPOSIT_NETWORKS[key].asset}, ${DEPOSIT_NETWORKS[key].network}`}
          >
            <AddressValue address={addresses ? addresses[key] : null} network={DEPOSIT_NETWORKS[key].network} />
          </Row>
        ))}
      </dl>
    </Panel>
  );
};
