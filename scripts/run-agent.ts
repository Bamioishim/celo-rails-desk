/**
 * The payout agent as an outside process: proposes invoices to a desk with
 * its agent key, exactly like any third-party agent would.
 *   RAILS_DESK_URL=http://localhost:3107 RAILS_DESK_AGENT_KEY=rd_agent_… npm run agent:run -- invoices.json
 * invoices.json: [{"invoiceId","payeeName","to","amount","memo"}]
 */
import fs from "node:fs";
import "./_env";

const url = process.env.RAILS_DESK_URL || "http://localhost:3107";
const agentKey = process.env.RAILS_DESK_AGENT_KEY;
if (!agentKey) {
  console.error("Set RAILS_DESK_AGENT_KEY (Connect tab in the app).");
  process.exit(1);
}
const file = process.argv[2];
const headers = { Authorization: `Bearer ${agentKey}`, "Content-Type": "application/json" };
if (!file) {
  const r = await fetch(`${url}/api/v1/agent/run`, { method: "POST", headers });
  const j = await r.json();
  console.log(`Handled ${j.handled} open invoice(s):`);
  for (const p of j.results ?? []) console.log(` ${p.invoiceId.padEnd(8)} ${String(p.amount).padStart(7)} → ${p.status.padEnd(9)} ${p.reasons[0]}`);
} else {
  const invoices = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const inv of invoices) {
    const r = await fetch(`${url}/api/v1/proposals`, { method: "POST", headers, body: JSON.stringify(inv) });
    const p = await r.json();
    console.log(` ${inv.invoiceId.padEnd(8)} ${String(inv.amount).padStart(7)} → ${p.status ?? r.status} ${p.reasons?.[0] ?? p.error}`);
  }
}
