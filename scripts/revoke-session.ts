/**
 * Revoke the agent's Altana session on Celo. One transaction.
 *   npm run altana:revoke            # dry run
 *   npm run altana:revoke -- --send  # really revoke
 *
 * Sessions are granted with `register: false` (see grant-session.ts), so there is
 * no Keystore entry to remove. revokeSession has no `register` option: it reads
 * the Keystore, finds no entry, skips the registry leg, and revokes the
 * account-level authority alone. That is the leg that strips the session's power,
 * and it returns the transaction hash. Cost: the relay fee only, in USD₮.
 */
import fs from "node:fs";
import path from "node:path";
import { APP_CODE, USDT } from "../src/lib/celo";
import { celoCode, key, SEND, stop } from "./_env";

const file = path.resolve(process.cwd(), process.env.ALTANA_SESSION_FILE || "data/session.json");
if (!fs.existsSync(file)) stop(`No session file at ${file}. Nothing to revoke.`);
const stored = JSON.parse(fs.readFileSync(file, "utf8"));
console.log("Revoke session", stored.publicKey, "on wallet", stored.walletAddress);
console.log(
  stored.registered
    ? "Keystore: the session key is listed, so the registry entry is revoked too."
    : "Keystore: no entry (granted with register: false). Only the account-level authority is revoked, which is what strips the session.",
);
if (!SEND) {
  console.log("Dry run. Re-run with --send to revoke.");
  process.exit(0);
}
const owner = key("OWNER_PRIVATE_KEY");
if (!owner) stop("Set OWNER_PRIVATE_KEY.");
const sdk = await import("@altananetwork/sdk");
const client = sdk.createClient({ chains: [sdk.CELO], appCode: [APP_CODE, ...(celoCode() ? [celoCode()!] : [])], agentIdentity: false });
const admin = sdk.signerFromPrivateKey(owner);
const wallet = await client.createWallet({ signer: admin });
const res = await client.revokeSession({ wallet, signer: admin, session: stored.publicKey, feeToken: USDT.address });
console.log("status:", res.status, "tx:", res.transactionHash);
for (const l of res.legs ?? []) console.log("  leg:", l.chainId, l.kind, l.status, (l as { transactionHash?: string }).transactionHash ?? (l as { reason?: string }).reason ?? "");
if (res.transactionHash) {
  fs.writeFileSync(file, JSON.stringify({ ...stored, revokeTx: res.transactionHash }, null, 2));
  console.log("Recorded the revoke hash in", file);
}
