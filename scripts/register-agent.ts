/**
 * ERC-8004 registration for the payout agent on Celo mainnet.
 *
 * grant-session.ts already registers the Altana wallet as an agent after its
 * first admin action. Use this when that step was skipped or failed.
 *   npm run erc8004:register            # dry run: checks the registry and prints the record
 *   npm run erc8004:register -- --send  # really register
 */
import { createPublicClient, http, parseAbi } from "viem";
import { celo } from "viem/chains";
import { APP_CODE, ERC8004_IDENTITY_REGISTRY, USDT } from "../src/lib/celo";
import { celoCode, key, loadMandate, SEND, stop } from "./_env";

const m = loadMandate();
const identity = {
  name: m.agentName,
  description: `Pays ${m.owner}'s approved contractor invoices in USD₮ on Celo, inside a weekly cap, a payee allowlist and an expiry. Built with Rails Desk.`,
  endpoint: process.env.RAILS_DESK_PUBLIC_URL || undefined,
};
const pc = createPublicClient({ chain: celo, transport: http(process.env.CELO_RPC_URL || "https://forno.celo.org") });
const code = await pc.getCode({ address: ERC8004_IDENTITY_REGISTRY }).catch(() => undefined);
console.log("ERC-8004 Identity Registry", ERC8004_IDENTITY_REGISTRY, code && code !== "0x" ? "· contract found on Celo" : "· could not read (offline?)");
console.log("record:", JSON.stringify(identity));

const owner = key("OWNER_PRIVATE_KEY");
if (owner) {
  const sdk = await import("@altananetwork/sdk");
  const client = sdk.createClient({ chains: [sdk.CELO], appCode: [APP_CODE, ...(celoCode() ? [celoCode()!] : [])], agentIdentity: false });
  const wallet = await client.createWallet({ signer: sdk.signerFromPrivateKey(owner) });
  const n = await pc.readContract({ address: ERC8004_IDENTITY_REGISTRY, abi: parseAbi(["function balanceOf(address) view returns (uint256)"]), functionName: "balanceOf", args: [wallet.address] }).catch(() => null);
  console.log("Altana wallet", wallet.address, "owns", n === null ? "?" : n.toString(), "ERC-8004 agent(s)");
  if (!SEND) process.exit(0);
  if (!celoCode()) stop("Set CELO_ATTRIBUTION_CODE first.");
  const out = await client.registerAgentIdentity({ wallet, signer: sdk.signerFromPrivateKey(owner), identity, feeToken: USDT.address });
  console.log(JSON.stringify(out, null, 2));
  if (out.status === "registered") console.log(`\nSet ERC8004_AGENT_ID=${out.agentId} in .env.local. Page: ${sdk.agentPageUrl(42220, out.agentId)}`);
} else {
  console.log("Dry run. Set OWNER_PRIVATE_KEY and re-run with --send to register.");
}
