/** Read-only: check a Celo mainnet transaction carries our ERC-8021 codes.  npm run tag:verify -- 0xHASH */
import { createPublicClient, http, type Hex } from "viem";
import { celo } from "viem/chains";
import { verifyTx } from "@celo/attribution-tags";

const hash = process.argv[2] as Hex;
if (!/^0x[0-9a-fA-F]{64}$/.test(hash ?? "")) {
  console.error("Usage: npm run tag:verify -- 0x<tx hash>");
  process.exit(1);
}
const client = createPublicClient({ chain: celo, transport: http(process.env.CELO_RPC_URL || "https://forno.celo.org") });
const res = await verifyTx({ client: client as never, hash });
console.log(res ? JSON.stringify(res) : "No ERC-8021 tag found on an executed call in this transaction.");
