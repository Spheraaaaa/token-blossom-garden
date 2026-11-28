import { Gavel, Settings, ShoppingBag, Wallet, type LucideIcon } from "lucide-react";

interface ProfileTab {
  value: string;
  label: string;
  icon: LucideIcon;
}

/** The sections of the account area, in the order they are shown everywhere. */
export const PROFILE_TABS = [
  { value: "nft", label: "NFTs", icon: ShoppingBag },
  { value: "wallet", label: "Wallet", icon: Wallet },
  { value: "bids", label: "Bids", icon: Gavel },
  { value: "settings", label: "Settings", icon: Settings },
] as const satisfies readonly ProfileTab[];

export type ProfileTabValue = (typeof PROFILE_TABS)[number]["value"];

/** What /profile opens with no `?tab=`: the owner's NFTs */
export const DEFAULT_PROFILE_TAB: ProfileTabValue = "nft";

const isProfileTab = (value: string | null): value is ProfileTabValue =>
  PROFILE_TABS.some((tab) => tab.value === value);

/** The tab named by `?tab=` in the address, or the default one when it names none. */
export const profileTabFromSearch = (search: URLSearchParams | string): ProfileTabValue => {
  const value = new URLSearchParams(search).get("tab");
  return isProfileTab(value) ? value : DEFAULT_PROFILE_TAB;
};

export const profileTabPath = (tab: ProfileTabValue) =>
  tab === DEFAULT_PROFILE_TAB ? "/profile" : `/profile?tab=${tab}`;
