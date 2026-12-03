/**
 * Grant the payout agent its Altana session on Celo mainnet.
 *
 *   npm run altana:grant                 # dry run: prints exactly what would be granted
 *   npm run altana:grant -- --desk desk_… # use that desk's mandate
 *   npm run altana:grant -- --send       # really grant (costs a small relay + Keystore fee)
 *
 * Needs OWNER_PRIVATE_KEY (wallet admin), AGENT_SESSION_KEY (the agent's key)
 * and CELO_ATTRIBUTION_CODE in .env.local. The first admin action also
 * registers the wallet as an ERC-8004 agent on Celo (Altana does it).
 */
import fs from "node:fs";
import path from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import { APP_CODE, CELO_CHAIN_ID, TRANSFER_SIGNATURE, USDT } from "../src/lib/celo";
import { toUnits } from "../src/lib/policy";
import { LOCAL_TOKENS, TEXTILE_REACTOR_CELO, TEXTILE_VAULT_EXECUTOR_CELO } from "../src/lib/textile";
import { previewFx } from "../src/lib/server/textile";
import { celoCode, key, loadMandate, SEND, stop } from "./_env";

const m = loadMandate();
const cap = toUnits(m.weeklyCap)!;
const expiry = Math.floor(new Date(m.expiresAt).getTime() / 1000);
// Local-currency payees: the session may also approve USD₮ to Textile's two settlement
// contracts, call them, and transfer the local token it bought. Nothing else.
const locals = [...new Set(m.payees.map((p) => p.currency).filter((c): c is "wBRL" | "wARS" => c === "wBRL" || c === "wARS"))];
const localCaps: { limit: bigint; period: "week"; token: `0x${string}` }[] = [];
for (const c of locals) {
  // Cap the local token at what the weekly USD₮ cap buys today on Textile, plus 10%.
  const q = await previewFx(c, cap).catch(() => null);
  if (!q) stop(`Could not price ${c} on Textile to size its cap. Try again.`);
  localCaps.push({ limit: (BigInt(q.buyAmount) * 110n) / 100n, period: "week", token: LOCAL_TOKENS[c].address });
}
const permissions = {
  calls: [
    { to: USDT.address, signature: TRANSFER_SIGNATURE },
    ...(locals.length
      ? [
          { to: USDT.address, signature: "approve(address,uint256)" },
          { to: TEXTILE_REACTOR_CELO },
          { to: TEXTILE_VAULT_EXECUTOR_CELO },
          ...locals.map((c) => ({ to: LOCAL_TOKENS[c].address, signature: TRANSFER_SIGNATURE })),
        ]
      : []),
  ],
  spend: [{ limit: cap, period: "week" as const, token: USDT.address }, ...localCaps],
};
const identity = {
  name: m.agentName,
  description: `Pays ${m.owner}'s approved contractor invoices in USD₮ on Celo, inside a weekly cap, a payee allowlist and an expiry. Built with Rails Desk.`,
  endpoint: process.env.RAILS_DESK_PUBLIC_URL || undefined,
};

console.log("Rails Desk · Altana session grant (Celo mainnet, chain " + CELO_CHAIN_ID + ")\n");
console.log("  works for     ", m.owner);
console.log("  calls allowed ", `${USDT.symbol} ${USDT.address} · ${TRANSFER_SIGNATURE}`);
console.log("  spend cap     ", `${m.weeklyCap} ${USDT.symbol} per week (= ${cap} units, 6 decimals; relay fees come out of this)`);
for (const c of permissions.calls.slice(1)) console.log("  also allowed  ", JSON.stringify(c));
for (const l of localCaps) console.log("  local cap     ", l.token, l.limit.toString(), "units / week");
console.log("  expiry        ", new Date(expiry * 1000).toISOString());
console.log("  tag codes     ", ["altana", APP_CODE, celoCode() ?? "<CELO_ATTRIBUTION_CODE missing>"].join(","));
console.log("  ERC-8004      ", JSON.stringify(identity));

const owner = key("OWNER_PRIVATE_KEY");
const agent = key("AGENT_SESSION_KEY");
if (owner) console.log("  owner signer  ", privateKeyToAccount(owner).address);
if (agent) console.log("  session key   ", privateKeyToAccount(agent).address);

if (!SEND) {
  console.log("\nDry run. Nothing was signed or sent. Re-run with --send to grant it.\n");
  process.exit(0);
}
if (!owner || !agent) stop("Set OWNER_PRIVATE_KEY and AGENT_SESSION_KEY in .env.local first.");
if (!celoCode()) stop("Set CELO_ATTRIBUTION_CODE first. Untagged mainnet transactions can never be credited later.");

const sdk = await import("@altananetwork/sdk");
const client = sdk.createClient({ chains: [sdk.CELO], appCode: [APP_CODE, celoCode()!], agentIdentity: identity });
const admin = sdk.signerFromPrivateKey(owner);
const wallet = await client.createWallet({ signer: admin });
console.log("\nAltana wallet:", wallet.address, "(fund it with a little USD₮ for payouts and fees)");
const session = await client.grantSession({
  wallet,
  signer: admin,
  sessionSigner: sdk.signerFromPrivateKey(agent),
  permissions,
  expiry,
  feeToken: USDT.address,
} as never);
console.log("status:", session.status, "tx:", session.transactionHash);
for (const a of session.agentIdentities ?? []) console.log("ERC-8004:", JSON.stringify(a));
const out = path.resolve(process.cwd(), process.env.ALTANA_SESSION_FILE || "data/session.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(sdk.serializeSession(session), null, 2));
console.log("Saved serialized session (no secret inside) to", out);
