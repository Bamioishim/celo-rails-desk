/**
 * Revoke the agent's Altana session on Celo. One transaction.
 *   npm run altana:revoke            # dry run
 *   npm run altana:revoke -- --send  # really revoke
 */
import fs from "node:fs";
import path from "node:path";
import { APP_CODE, USDT } from "../src/lib/celo";
import { celoCode, key, SEND, stop } from "./_env";

const file = path.resolve(process.cwd(), process.env.ALTANA_SESSION_FILE || "data/session.json");
if (!fs.existsSync(file)) stop(`No session file at ${file}. Nothing to revoke.`);
const stored = JSON.parse(fs.readFileSync(file, "utf8"));
console.log("Revoke session", stored.publicKey, "on wallet", stored.walletAddress);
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
