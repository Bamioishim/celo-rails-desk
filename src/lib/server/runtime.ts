import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Address, Hex } from "viem";
import { attributionCodes, buildPayoutCall, CELO_CHAIN_ID, APP_CODE, USDT } from "../celo";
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
  if (wantsLive && hasKey && session && !celoCode()) notes.push("Live mode refuses to send untagged transactions.");
  return {
    mode: live ? "live" : "dry_run",
    chainId: CELO_CHAIN_ID,
    attributionCodes: attributionCodes(celoCode()),
    celoCodeSet: !!celoCode(),
    sessionWallet: session?.walletAddress ?? null,
    sessionExpiry: session?.expiry ?? null,
    erc8004AgentId: (process.env.ERC8004_AGENT_ID ?? "").trim() || null,
    notes,
  };
}

export type ExecResult =
  | { ok: true; mode: "dry_run"; call: { to: string; data: Hex }; tagCodes: string[] }
  | { ok: true; mode: "live"; call: { to: string; data: Hex }; hash: string; tagCodes: string[] }
  | { ok: false; mode: "dry_run" | "live"; call: { to: string; data: Hex }; error: string; tagCodes: string[] };

/**
 * Pays one approved invoice. In dry run it returns the exact tagged call.
 * In live mode the Altana session key sends it through the Celo relay; the
 * chain itself rejects anything outside the session's cap, allowlist or expiry.
 */
export async function executePayout(to: Address, units: bigint): Promise<ExecResult> {
  const status = runtimeStatus();
  const preview = buildPayoutCall(to, units, celoCode());
  const call = { to: preview.to as string, data: preview.data };
  if (status.mode !== "live") return { ok: true, mode: "dry_run", call, tagCodes: status.attributionCodes };

  try {
    const sdk = await import("@altananetwork/sdk");
    const codes = [APP_CODE, celoCode()!];
    const client = sdk.createClient({ chains: [sdk.CELO], appCode: codes, agentIdentity: false });
    const stored = readSessionFile()!;
    const session = sdk.deserializeSession(stored as never, sdk.signerFromPrivateKey(process.env.AGENT_SESSION_KEY as Hex));
    // Altana appends the ERC-8021 tag itself (altana,rails_desk,celo_…), so send the plain transfer.
    const res = await client.execute({
      session,
      calls: [{ to: USDT.address, data: preview.body, value: 0n }],
      feeToken: USDT.address,
    });
    if (res.status !== "CONFIRMED" || !res.transactionHash) {
      return { ok: false, mode: "live", call, error: `Relay status ${res.status}${res.statusCode ? ` (${res.statusCode})` : ""}`, tagCodes: status.attributionCodes };
    }
    return { ok: true, mode: "live", call, hash: res.transactionHash, tagCodes: status.attributionCodes };
  } catch (e) {
    return { ok: false, mode: "live", call, error: e instanceof Error ? e.message : String(e), tagCodes: status.attributionCodes };
  }
}
