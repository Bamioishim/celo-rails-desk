import type { Address } from "viem";

/**
 * Textile FX on Celo mainnet (chain 42220). Addresses copied from the Textile
 * address book: https://docs.textilecredit.com/protocol/address-book
 */
export const TEXTILE_API = "https://api.textilecredit.com/v2";
export const TEXTILE_REACTOR_CELO: Address = "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3";
export const TEXTILE_VAULT_EXECUTOR_CELO: Address = "0x01b006d5c687bde182aa36F542f1f014144742e2";

export type PayCurrency = "USDT" | "wBRL" | "wARS";

/** Local stablecoins a payee can be paid in. Both are Ripio wFIAT, 18 decimals, live USD₮ corridors on Textile. */
export const LOCAL_TOKENS: Record<Exclude<PayCurrency, "USDT">, { address: Address; symbol: string; decimals: number; country: string }> = {
  wBRL: { address: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0", symbol: "wBRL", decimals: 18, country: "Brazilian real" },
  wARS: { address: "0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D", symbol: "wARS", decimals: 18, country: "Argentine peso" },
};

export const CURRENCY_LABEL: Record<PayCurrency, string> = {
  USDT: "USD₮",
  wBRL: "wBRL · Brazilian real",
  wARS: "wARS · Argentine peso",
};

/** Max price move we accept between the preview the desk showed and the firm quote. */
export const MAX_SLIPPAGE_BPS = 100n; // 1%

export type FxQuote = {
  kind: "preview" | "firm";
  currency: Exclude<PayCurrency, "USDT">;
  sellAmount: string; // USD₮ units (6 dp)
  takerPays: string; // USD₮ units leaving the wallet, fee included
  buyAmount: string; // local token units (18 dp)
  feeAmount: string;
  rate: string; // local per USD₮, human readable
  rfqId?: string;
  expiresAt?: string;
  spender?: string;
  at: string;
};
