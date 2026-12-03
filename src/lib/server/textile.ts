import "server-only";
import { decodeFunctionData, encodeFunctionData, erc20Abi, formatUnits, getAddress, type Address, type Hex } from "viem";
import { CELO_CHAIN_ID, USDT } from "../celo";
import { LOCAL_TOKENS, MAX_SLIPPAGE_BPS, TEXTILE_API, TEXTILE_REACTOR_CELO, TEXTILE_VAULT_EXECUTOR_CELO, type FxQuote, type PayCurrency } from "../textile";

type Local = Exclude<PayCurrency, "USDT">;

function rateOf(sell: bigint, buy: bigint, decimals: number) {
  if (sell === 0n) return "0";
  const r = Number(formatUnits(buy, decimals)) / Number(formatUnits(sell, USDT.decimals));
  return r.toLocaleString("en-US", { maximumFractionDigits: r < 10 ? 4 : 2 });
}

async function post(path: string, body: unknown, apiKey?: string) {
  const res = await fetch(TEXTILE_API + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(path.includes("request") ? 75_000 : 15_000),
    cache: "no-store",
  });
  const j = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>; error?: { code?: string; message?: string } };
  if (!res.ok || !j.data) throw new Error(`Textile ${path} ${res.status}: ${j.error?.message ?? j.error?.code ?? "no data"}`);
  return j.data;
}

/** Keyless, free, indicative price. Nothing is reserved or signed. */
export async function previewFx(currency: Local, usdtUnits: bigint): Promise<FxQuote> {
  const t = LOCAL_TOKENS[currency];
  const d = await post("/rfq/preview", { chainId: CELO_CHAIN_ID, sellToken: USDT.address, buyToken: t.address, sellAmount: usdtUnits.toString() });
  if (d.status !== "preview") throw new Error(`Textile has no ${currency} quote for this size right now (${String(d.reason ?? d.noQuoteReason ?? d.status)}).`);
  const buy = BigInt(String(d.buyAmount));
  return {
    kind: "preview",
    currency,
    sellAmount: String(d.sellAmount),
    takerPays: String(d.takerPays),
    buyAmount: buy.toString(),
    feeAmount: String(d.feeAmount),
    rate: rateOf(usdtUnits, buy, t.decimals),
    at: new Date().toISOString(),
  };
}

export type FirmFx = { quote: FxQuote; approval: { to: Address; data: Hex }; swap: { to: Address; data: Hex }; spender: Address };

/**
 * Firm RFQ quote bound to the Altana wallet (taker). Needs a Textile partner
 * key (TEXTILE_API_KEY), so the smart wallet does not have to sign a proof.
 * Every address the quote returns is checked against the address book.
 */
export async function firmFx(currency: Local, usdtUnits: bigint, taker: Address, preview?: FxQuote): Promise<FirmFx> {
  const apiKey = process.env.TEXTILE_API_KEY;
  if (!apiKey) throw new Error("TEXTILE_API_KEY is not set, so no firm Textile quote can be requested.");
  const t = LOCAL_TOKENS[currency];
  const d = await post("/rfq/request", { chainId: CELO_CHAIN_ID, sellToken: USDT.address, buyToken: t.address, sellAmount: usdtUnits.toString(), taker }, apiKey);
  if (d.status !== "quoted") throw new Error(`Textile returned ${String(d.status)} (${String(d.noQuoteReason ?? d.reason ?? "no maker")}).`);
  const q = d.quote as Record<string, string>;
  const tx = d.transactions as { approval: { to: string; data: Hex }; swap: { to: string; data: Hex } };
  const allowedSpenders = [TEXTILE_REACTOR_CELO, TEXTILE_VAULT_EXECUTOR_CELO].map((a) => a.toLowerCase());
  // The spender is whatever Textile's own approval names (reactor, or the vault executor for vault fills).
  const named = decodeFunctionData({ abi: erc20Abi, data: tx.approval.data });
  if (named.functionName !== "approve") throw new Error("Textile approval is not an approve() call; refusing.");
  const spender = getAddress(named.args[0] as Address);
  if (!allowedSpenders.includes(spender.toLowerCase())) throw new Error(`Quote names an unknown spender ${spender}; refusing.`);
  if (!allowedSpenders.includes(tx.swap.to.toLowerCase())) throw new Error(`Swap goes to ${tx.swap.to}, not a Textile contract; refusing.`);
  if (tx.approval.to.toLowerCase() !== USDT.address.toLowerCase()) throw new Error("Approval is not for USD₮; refusing.");
  const takerPays = BigInt(q.takerPays);
  if (takerPays > usdtUnits) throw new Error("Quote would spend more USD₮ than the approved invoice; refusing.");
  const buy = BigInt(q.buyAmount);
  if (preview && buy * 10_000n < BigInt(preview.buyAmount) * (10_000n - MAX_SLIPPAGE_BPS)) throw new Error("Firm price moved more than 1% from the preview; refusing.");
  if (q.expiresAt && Date.parse(q.expiresAt) < Date.now() + 5_000) throw new Error("Quote expires too soon; ask again.");
  // Approve exactly takerPays to the spender the quote names (never unlimited).
  const approval = { to: USDT.address, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, takerPays] }) };
  return {
    quote: { kind: "firm", currency, sellAmount: q.sellAmount, takerPays: q.takerPays, buyAmount: q.buyAmount, feeAmount: q.feeAmount, rate: rateOf(usdtUnits, buy, t.decimals), rfqId: String(d.rfqId), expiresAt: q.expiresAt, spender, at: new Date().toISOString() },
    approval,
    swap: { to: getAddress(tx.swap.to), data: tx.swap.data },
    spender,
  };
}

export async function reportFxTx(rfqId: string, txHash: string) {
  const apiKey = process.env.TEXTILE_API_KEY;
  if (!apiKey) return;
  await post(`/rfq/${rfqId}/submit`, { txHash }, apiKey).catch(() => {});
}
