import fs from "node:fs";
import path from "node:path";
import type { Hex } from "viem";
import type { Mandate } from "../src/lib/policy";
import { sampleMandate } from "../src/lib/sample";

for (const f of [".env.local", ".env"]) {
  const p = path.resolve(process.cwd(), f);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

export const SEND = process.argv.includes("--send");

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export function key(name: string): Hex | null {
  const v = (process.env[name] ?? "").trim();
  return /^0x[0-9a-fA-F]{64}$/.test(v) ? (v as Hex) : null;
}

export function celoCode(): string | null {
  const c = (process.env.CELO_ATTRIBUTION_CODE ?? "").trim();
  return /^[a-z0-9_]{1,32}$/.test(c) ? c : null;
}

/** Mandate from a desk file (--desk desk_…) or the sample studio. */
export function loadMandate(): Mandate {
  const id = arg("--desk");
  if (id) {
    const f = path.resolve(process.cwd(), "data/desks", `${id}.json`);
    return JSON.parse(fs.readFileSync(f, "utf8")).mandate as Mandate;
  }
  return sampleMandate();
}

export function stop(msg: string): never {
  console.error("\n✋ " + msg + "\n");
  process.exit(1);
}
