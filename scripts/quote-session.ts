/**
 * What the Altana grant, payouts, ERC-8004 identity and revoke cost on Celo
 * mainnet, quoted from the live relay. Nothing is signed or sent, no funds are
 * needed, and no key from .env.local is read: the quote runs against a
 * throwaway wallet whose key is generated here and never printed or saved.
 *
 *   npm run altana:quote
 */
import { generatePrivateKey } from "viem/accounts";
import { createPublicClient, encodeFunctionData, formatEther, formatUnits, http, parseAbi } from "viem";
import { celo } from "viem/chains";
import { APP_CODE, TRANSFER_SIGNATURE, USDT } from "../src/lib/celo";

const sdk = await import("@altananetwork/sdk");
const pc = createPublicClient({ chain: celo, transport: http("https://forno.celo.org") });
const regFee = await pc.readContract({
  address: sdk.CELO.keyStoreController,
  abi: parseAbi(["function getRegistrationFeeInWei() view returns (uint256)"]),
  functionName: "getRegistrationFeeInWei",
});

const client = sdk.createClient({ chains: [sdk.CELO], appCode: [APP_CODE], agentIdentity: false });
const admin = sdk.signerFromPrivateKey(generatePrivateKey());
const session = sdk.signerFromPrivateKey(generatePrivateKey());
const wallet = await client.createWallet({ signer: admin }); // counterfactual: no transaction
const relay = (await import("../node_modules/@altananetwork/sdk/dist/internal/relay.js")) as {
  buildRelayClient: (n: unknown) => unknown;
  keyDescriptorFromSigner: (s: unknown, o: unknown) => unknown;
};
const rc = relay.buildRelayClient(sdk.CELO) as never;
const asAdmin = { submittingKey: { type: "secp256k1", publicKey: admin.publicKey, role: "admin" }, network: sdk.CELO, feeToken: USDT.address };
// The first-action admin Keystore registration is priced separately below, so it is left out here.
const quote = async (calls: { to: `0x${string}`; data?: `0x${string}` }[], extra: object = {}) => {
  try {
    const q = await sdk.quoteCalls(rc, wallet.address, admin, calls, { ...asAdmin, skipFirstActionPrepend: true, ...extra } as never);
    return `${formatUnits(q.fee, 6)} ${USDT.symbol}`;
  } catch (e) {
    return `could not quote (${String(e).split("\n")[0].slice(0, 160)})`;
  }
};
const expiry = Math.floor(Date.now() / 1000) + 7 * 86400;
const descriptor = relay.keyDescriptorFromSigner(session, {
  role: "session",
  expiry,
  permissions: { calls: [{ to: USDT.address, signature: TRANSFER_SIGNATURE }], spend: [{ limit: 50_000_000n, period: "week", token: USDT.address }] },
});
const transfer = encodeFunctionData({ abi: parseAbi(["function transfer(address,uint256)"]), functionName: "transfer", args: [wallet.address, 0n] });
const uri = sdk.encodeErc8004AgentUri(sdk.agentIdentityFile(sdk.CELO, wallet.address as never, { name: "Rails Desk payout agent" }) as never);

console.log("Rails Desk · Altana cost quote on Celo mainnet (nothing signed or sent)\n");
console.log("  admin Keystore registration (first admin action, any `register`):", formatEther(regFee), "CELO;",
  formatEther(sdk.registrationValueFor(regFee)), "CELO sent with the 10% margin, excess refunded");
console.log("  session Keystore registration (skipped with register: false):     ", formatEther(regFee), "CELO");
console.log("  relay fee, grant authorization:", await quote([], { authorizeKeys: [descriptor] }));
console.log("  relay fee, one USD₮ transfer:  ", await quote([{ to: USDT.address, data: transfer }]));
console.log("  relay fee, ERC-8004 register:  ", await quote([sdk.buildErc8004RegisterCall(42220, uri, [sdk.ALTANA_AGENT_TAG] as never) as never]));
console.log("  relay fee, revoke:              not quotable before a grant (the relay needs the key on the account); expect about one transfer's fee");
console.log("\nFaucets: 0.25 CELO and 0.10 USD₮ per claim. The admin registration alone needs the CELO above.");
