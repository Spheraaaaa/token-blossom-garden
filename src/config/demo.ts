/**
 * The site runs as a demonstration: nothing on it is meant to involve real money.
 *
 * While it does:
 *   - every page carries the notice below;
 *   - deposits are described and accepted on test networks only (see ./wallets.ts);
 *   - identity documents cannot be uploaded;
 *   - bids are sample rows added in the database, and accepting one credits demo funds.
 *
 * The switch itself lives in the database (public.is_demo_mode, read through
 * useDemoMode). This constant is only what the site assumes until the database
 * has answered.
 *
 * Leaving demo mode means asking people for real funds. Before that the figures on
 * the home page, the "verification" step of selling an NFT, the catalogue and the
 * bids have to describe things that actually exist.
 */
export const DEMO_MODE = false;

export const DEMO_NOTICE =
  "Demo project. Balances, bids, NFTs and statistics here are not real. Do not send real funds or upload real documents.";

/** The same warning in as few words as a narrow bar leaves room for */
export const DEMO_NOTICE_SHORT = "Demo project. Do not send real funds.";
