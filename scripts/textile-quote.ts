/**
 * Read-only: live Textile FX preview price on Celo mainnet. Keyless, free, reserves nothing.
 *   npm run textile:quote -- 240 wBRL
 */
import "./_env";
import { previewFx } from "../src/lib/server/textile";
import { toUnits } from "../src/lib/policy";

const amount = process.argv[2] ?? "100";
const cur = (process.argv[3] ?? "wBRL") as "wBRL" | "wARS";
const units = toUnits(amount);
if (!units || !["wBRL", "wARS"].includes(cur)) {
  console.error("Usage: npm run textile:quote -- <USD₮ amount> <wBRL|wARS>");
  process.exit(1);
}
const q = await previewFx(cur, units);
console.log(`${amount} USD₮ → ${(Number(BigInt(q.buyAmount) / 10n ** 12n) / 1e6).toLocaleString("en-US")} ${cur}  (rate ${q.rate}, fee ${Number(q.feeAmount) / 1e6} USD₮, preview)`);
