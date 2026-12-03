import "server-only";
import fs from "node:fs";
import path from "node:path";
import { concat, type Address, type Hex } from "viem";
import { attributionCodes, buildPayoutCall, CELO_CHAIN_ID, APP_CODE, USDT, tagFor } from "../celo";
import { LOCAL_TOKENS, TEXTILE_REACTOR_CELO, type FxQuote, type PayCurrency } from "../textile";
import { firmFx, previewFx, reportFxTx } from "./textile";
import { storageKind } from "./store";
import type { RuntimeStatus } from "../types";

function celoCode(): string | null {
  const c = (process.env.CELO_ATTRIBUTION_CODE ?? "").trim();
  return /^[a-z0-9_]{1,32}$/.test(c) ? c : null;
}

type SerializedSessionLike = { walletAddress: string; publicKey: string; expiry: number; permissions: unknown };

function readSessionFile(): SerializedSessionLike | null {
  const f = process.env.ALTANA_SESSION_FILE;
  if (!f) return null;
  try {
    return JSON.parse(fs.readFileSync(path.resolve(/*turbopackIgnore: true*/ process.cwd(), f), "utf8"));
  } catch {
    return null;
  }
}

/** Live only when explicitly switched on AND every piece is present. */
export function runtimeStatus(): RuntimeStatus {
  const session = readSessionFile();
  const wantsLive = process.env.RAILS_DESK_LIVE === "1";
  const hasKey = /^0x[0-9a-fA-F]{64}$/.test(process.env.AGENT_SESSION_KEY ?? "");
  const notes: string[] = [];
  if (!wantsLive) notes.push("Dry run: every payout is built and tagged exactly as it would be sent, but nothing is sent.");
  if (wantsLive && !hasKey) notes.push("RAILS_DESK_LIVE is on but AGENT_SESSION_KEY is missing, so the desk stays in dry run.");
  if (wantsLive && !session) notes.push("RAILS_DESK_LIVE is on but no Altana session file was found, so the desk stays in dry run.");
  if (!celoCode()) notes.push("No Celo attribution code yet. Enroll on Loops House and set CELO_ATTRIBUTION_CODE before the first mainnet payout.");
  const live = wantsLive && hasKey && !!session && !!celoCode();
  if (storageKind() === "instance_tmp") notes.push("Storage: no shared database is connected, so each server instance keeps desks in /tmp and your browser carries a sealed copy of its desk. Fine for a demo; connect Redis for durable desks.");
  if (!process.env.TEXTILE_API_KEY) notes.push("Textile FX: live prices come from Textile's public preview. A firm quote (needed to really convert) needs TEXTILE_API_KEY.");
  if (wantsLive && hasKey && session && !celoCode()) notes.push("Live mode refuses to send untagged transactions.");
  return {
    mode: live ? "live" : "dry_run",
    chainId: CELO_CHAIN_ID,
    attributionCodes: attributionCodes(celoCode()),
    celoCodeSet: !!celoCode(),
    sessionWallet: session?.walletAddress ?? null,
    sessionExpiry: session?.expiry ?? null,
    erc8004AgentId: (process.env.ERC8004_AGENT_ID ?? "").trim() || null,
    revokeTxHash: /^0x[0-9a-fA-F]{64}$/.test(process.env.REVOKE_TX_HASH ?? "") ? process.env.REVOKE_TX_HASH! : null,
    storage: storageKind(),
    textileKey: !!process.env.TEXTILE_API_KEY,
    notes,
  };
}

export type Step = { to: string; label: string; data?: string };

type Base = { call: { to: string; data: Hex }; tagCodes: string[]; steps: Step[]; fx?: (FxQuote & { error?: string }) | null };
export type ExecResult =
  | ({ ok: true; mode: "dry_run" } & Base)
  | ({ ok: true; mode: "live"; hash: string } & Base)
  | ({ ok: false; mode: "dry_run" | "live"; error: string } & Base);

/**
 * Pays one approved invoice. In dry run it returns the exact tagged calls
 * (and, for a local-currency payee, a real Textile preview price).
 * In live mode the Altana session key sends them through the Celo relay; the
 * chain itself rejects anything outside the session's cap, allowlist or expiry.
 */
export async function executePayout(to: Address, units: bigint, currency: PayCurrency = "USDT"): Promise<ExecResult> {
  const status = runtimeStatus();
  const tagCodes = status.attributionCodes;
  if (currency !== "USDT") return executeFx(to, units, currency, status.mode === "live");

  const preview = buildPayoutCall(to, units, celoCode());
  const call = { to: preview.to as string, data: preview.data };
  const steps: Step[] = [{ to: USDT.address, label: `USD₮.transfer → payee`, data: preview.data }];
  if (status.mode !== "live") return { ok: true, mode: "dry_run", call, tagCodes, steps };

  try {
    const { client, session } = await altana();
    // Altana appends the ERC-8021 tag itself (altana,rails_desk,celo_…), so send the plain transfer.
    const res = await client.execute({ session, calls: [{ to: USDT.address, data: preview.body, value: 0n }], feeToken: USDT.address });
    if (res.status !== "CONFIRMED" || !res.transactionHash) {
      return { ok: false, mode: "live", call, steps, error: `Relay status ${res.status}${res.statusCode ? ` (${res.statusCode})` : ""}`, tagCodes };
    }
    return { ok: true, mode: "live", call, steps, hash: res.transactionHash, tagCodes };
  } catch (e) {
    return { ok: false, mode: "live", call, steps, error: e instanceof Error ? e.message : String(e), tagCodes };
  }
}

async function altana() {
  const sdk = await import("@altananetwork/sdk");
  const client = sdk.createClient({ chains: [sdk.CELO], appCode: [APP_CODE, celoCode()!], agentIdentity: false });
  const stored = readSessionFile()!;
  const session = sdk.deserializeSession(stored as never, sdk.signerFromPrivateKey(process.env.AGENT_SESSION_KEY as Hex));
  return { client, session, wallet: stored.walletAddress as Address };
}

/**
 * Local-currency payout: one Altana batch, three calls, one transaction:
 *   1. USD₮.approve(Textile spender, takerPays)   exact amount, never unlimited
 *   2. Textile swap (USD₮ → wBRL/wARS), tagged
 *   3. wBRL/wARS.transfer(payee, buyAmount)       tagged by Altana
 * The USD₮ leaving the wallet is the approved invoice amount, so the weekly cap still applies.
 */
async function executeFx(to: Address, units: bigint, currency: Exclude<PayCurrency, "USDT">, live: boolean): Promise<ExecResult> {
  const t = LOCAL_TOKENS[currency];
  const tagCodes = runtimeStatus().attributionCodes;
  let preview: FxQuote | null = null;
  let previewError: string | undefined;
  try {
    preview = await previewFx(currency, units);
  } catch (e) {
    previewError = e instanceof Error ? e.message : String(e);
  }
  const buy = preview ? BigInt(preview.buyAmount) : 0n;
  const out = buildPayoutCall(to, buy, celoCode(), t.address);
  const call = { to: t.address as string, data: out.data };
  const stepsFor = (spender: string, takerPays: string, swap?: { to: string; data: string }): Step[] => [
    { to: USDT.address, label: `USD₮.approve(Textile, ${takerPays} units)` },
    { to: swap?.to ?? TEXTILE_REACTOR_CELO, label: swap ? "Textile swap USD₮ → " + t.symbol + " (tagged)" : `Textile swap USD₮ → ${t.symbol} (firm quote is fetched only when sending)`, data: swap?.data },
    { to: t.address, label: `${t.symbol}.transfer → payee`, data: out.data },
  ];
  if (!live) {
    return {
      ok: true,
      mode: "dry_run",
      call,
      tagCodes,
      steps: stepsFor(TEXTILE_REACTOR_CELO, preview?.takerPays ?? units.toString()),
      fx: preview ?? { kind: "preview", currency, sellAmount: units.toString(), takerPays: units.toString(), buyAmount: "0", feeAmount: "0", rate: "?", at: new Date().toISOString(), error: previewError },
    };
  }
  try {
    const { client, session, wallet } = await altana();
    const firm = await firmFx(currency, units, wallet, preview ?? undefined);
    const delivered = BigInt(firm.quote.buyAmount);
    const transfer = buildPayoutCall(to, delivered, celoCode(), t.address);
    const swapData = concat([firm.swap.data, tagFor(celoCode())]) as Hex;
    const steps = stepsFor(firm.spender, firm.quote.takerPays, { to: firm.swap.to, data: swapData });
    steps[2].data = transfer.data;
    const res = await client.execute({
      session,
      calls: [
        { to: firm.approval.to, data: firm.approval.data, value: 0n },
        { to: firm.swap.to, data: swapData, value: 0n },
        { to: t.address, data: transfer.body, value: 0n },
      ],
      feeToken: USDT.address,
    });
    const fx = firm.quote;
    if (res.status !== "CONFIRMED" || !res.transactionHash) {
      return { ok: false, mode: "live", call: { to: t.address, data: transfer.data }, steps, fx, tagCodes, error: `Relay status ${res.status}${res.statusCode ? ` (${res.statusCode})` : ""}` };
    }
    if (fx.rfqId) await reportFxTx(fx.rfqId, res.transactionHash);
    return { ok: true, mode: "live", call: { to: t.address, data: transfer.data }, steps, fx, tagCodes, hash: res.transactionHash };
  } catch (e) {
    return { ok: false, mode: "live", call, steps: stepsFor(TEXTILE_REACTOR_CELO, units.toString()), fx: preview, tagCodes, error: e instanceof Error ? e.message : String(e) };
  }
}
