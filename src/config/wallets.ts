/**
 * Default platform deposit addresses.
 *
 * The database hands out the addresses (see hooks/useDepositAddresses and the
 * deposit_addresses table); these are the same defaults, used only when the
 * database cannot be reached. Keep them equal to the default rows there.
 *
 * They are shared PureNFT addresses — NOT personal wallets. Deposits are matched
 * to a user by the transaction hash the user submits on the Deposit page.
 */
export const DEFAULT_DEPOSIT_ADDRESSES = {
  eth: "0x90c415f420Bb6E8deDd66DFF7aBd31728773373E", // ERC-20
  trc20: "TEKFP6xskYUdzz5cKDSSMXE9YWYPXcikXF", // USDT TRC-20
} as const;

export type DepositNetworkKey = keyof typeof DEFAULT_DEPOSIT_ADDRESSES;

/**
 * How each deposit address is presented. The site is a demo (see ./demo.ts), so
 * both are test networks: the funds on them have no monetary value.
 *
 * An address is the same string on a test network and on the main one. That is why
 * the page names the network everywhere and the ETH QR code carries the Sepolia
 * chain id (EIP-681), so a wallet that reads it switches to the test network.
 */
export const DEPOSIT_NETWORKS: Record<DepositNetworkKey, {
  asset: string;
  /** Value stored in transactions.currency_type */
  currency: "eth" | "usdt";
  network: string;
  /** What the QR code of a deposit address carries */
  qrValue: (address: string) => string;
  hashHint: string;
  hashPattern: RegExp;
}> = {
  eth: {
    asset: "ETH",
    currency: "eth",
    network: "Sepolia test network",
    qrValue: (address) => `ethereum:${address}@11155111`,
    hashHint: "A Sepolia transaction hash starts with 0x and is 66 characters long.",
    hashPattern: /^0x[a-fA-F0-9]{64}$/,
  },
  trc20: {
    asset: "USDT",
    currency: "usdt",
    network: "TRON Nile test network (TRC-20)",
    qrValue: (address) => address,
    hashHint: "A TRON transaction hash is 64 characters: digits and the letters a to f.",
    hashPattern: /^[a-fA-F0-9]{64}$/,
  },
};
