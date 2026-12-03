import { encodeFunctionData, concat, getAddress, keccak256, toHex, type Address, type Hex } from "viem";
import { toDataSuffix, fromDataSuffix } from "@celo/attribution-tags";

/** Celo mainnet. The only chain this product sends on. */
export const CELO_CHAIN_ID = 42220;
export const CELO_EXPLORER = "https://celoscan.io";

/** USD₮ on Celo mainnet (6 decimals). */
export const USDT: { address: Address; symbol: string; decimals: number } = {
  address: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  symbol: "USD₮",
  decimals: 6,
};

/** ERC-8004 Identity Registry on Celo mainnet. */
export const ERC8004_IDENTITY_REGISTRY: Address = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";

/** Altana Keystore on Celo mainnet (from docs.altana.network/concepts/networks). */
export const ALTANA_KEYSTORE_CELO: Address = "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c";

/** This app's own ERC-8021 code. The Celo-issued code is added next to it. */
export const APP_CODE = "rails_desk";

export const TRANSFER_SIGNATURE = "transfer(address,uint256)";

const erc20TransferAbi = [
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

/** Codes the transaction carries. Altana always puts `altana` first. */
export function attributionCodes(celoCode?: string | null): string[] {
  const codes = ["altana", APP_CODE];
  if (celoCode && /^[a-z0-9_]{1,32}$/.test(celoCode)) codes.push(celoCode);
  return codes;
}

export function transferData(to: Address, units: bigint): Hex {
  return encodeFunctionData({ abi: erc20TransferAbi, functionName: "transfer", args: [to, units] });
}

/** The exact call the agent's session sends: USD₮.transfer(to, units) + ERC-8021 tag. */
export function buildPayoutCall(to: Address, units: bigint, celoCode?: string | null, token: Address = USDT.address) {
  const body = transferData(to, units);
  const tag = toDataSuffix(attributionCodes(celoCode));
  return { to: token, value: 0n, data: concat([body, tag]) as Hex, body, tag };
}

export function tagFor(celoCode?: string | null): Hex {
  return toDataSuffix(attributionCodes(celoCode));
}

export type CalldataPart = { label: string; hex: string; note: string };

/** Splits tagged transfer calldata into labelled pieces for the UI. */
export function explainCalldata(data: Hex): CalldataPart[] {
  const h = data.slice(2);
  const parts: CalldataPart[] = [
    { label: "selector", hex: h.slice(0, 8), note: "transfer(address,uint256)" },
    { label: "to", hex: h.slice(8, 72), note: "0x" + h.slice(32, 72) },
    { label: "amount", hex: h.slice(72, 136), note: BigInt("0x" + (h.slice(72, 136) || "0")).toString() + " units" },
  ];
  const rest = h.slice(136);
  if (rest.length >= 36) {
    const marker = rest.slice(-32);
    const schema = rest.slice(-34, -32);
    const len = rest.slice(-36, -34);
    const codes = rest.slice(0, -36);
    const decoded = fromDataSuffix(("0x" + rest) as Hex);
    parts.push(
      { label: "codes", hex: codes, note: decoded ? decoded.codes.join(",") : "?" },
      { label: "length", hex: len, note: parseInt(len, 16) + " bytes" },
      { label: "schema", hex: schema, note: "ERC-8021 schema " + parseInt(schema, 16) },
      { label: "marker", hex: marker, note: "ERC-8021 marker" },
    );
  }
  return parts;
}

/** Deterministic sample address for demo payees (no real person behind it). */
export function sampleAddress(seed: string): Address {
  return getAddress("0x" + keccak256(toHex("rails-desk-sample:" + seed)).slice(-40));
}

export function txUrl(hash: string) {
  return `${CELO_EXPLORER}/tx/${hash}`;
}
export function addressUrl(a: string) {
  return `${CELO_EXPLORER}/address/${a}`;
}
