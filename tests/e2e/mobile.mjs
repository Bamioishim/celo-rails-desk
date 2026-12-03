// Tap-through test on iPhone-sized viewports (Chromium with iPhone emulation).
// Usage: BASE=http://localhost:3107 node tests/e2e/mobile.mjs
import { chromium, devices } from "playwright";

const BASE = process.env.BASE || "http://localhost:3107";
const SHOTS = process.env.SHOTS || "";
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond, extra }); if (!cond) console.log("FAIL", name, extra); };

async function noOverflow(page, label) {
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok(`${label}: no horizontal overflow`, w.sw <= w.cw + 1, JSON.stringify(w));
}

async function smallTargets(page, label) {
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll("button, a, select, input:not([type=range])")]
      .filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== "hidden" && (r.height < 32 || r.width < 32); })
      .map((e) => `${e.tagName}:${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`),
  );
  ok(`${label}: tap targets ≥ 32px`, bad.length === 0, bad.join(" | "));
}

for (const devName of ["iPhone 13", "iPhone SE"]) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices[devName] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !expected400(m) && errors.push(m.text()));
  let allow400 = 0;
  const expected400 = (m) => allow400 > 0 && m.text().includes("status of 400") && allow400--;
  const L = (s) => `[${devName}] ${s}`;

  // Landing
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await noOverflow(page, L("landing"));
  await smallTargets(page, L("landing"));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${devName}-landing.png`, fullPage: true });

  // Landing sections + nav anchors are real
  for (const id of ["features", "how", "questions", "try"]) ok(L(`landing #${id} exists`), (await page.locator("#" + id).count()) === 1);
  ok(L("no numbered step labels"), !/\bStep \d\b|\b0[1-5]\b/.test(await page.locator("main, body").first().innerText()));
  await page.getByRole("link", { name: "Try the simulated demo" }).first().tap();
  await page.waitForURL("**/demo");
  await noOverflow(page, L("demo"));
  await smallTargets(page, L("demo"));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${devName}-demo.png`, fullPage: true });

  // Step cards
  await page.getByRole("tab", { name: /Grant/ }).scrollIntoViewIfNeeded();
  for (const t of ["Read", "Check", "Pay", "Revoke", "Grant"]) {
    await page.getByRole("tab", { name: new RegExp(t) }).tap();
    ok(L(`step tab ${t} selects`), (await page.getByRole("tab", { name: new RegExp(t) }).getAttribute("aria-selected")) === "true");
  }
  await page.getByRole("button", { name: "Next step" }).tap();
  ok(L("next step moves to Read"), (await page.getByRole("tab", { name: /Read/ }).getAttribute("aria-selected")) === "true");
  await page.getByRole("button", { name: "Previous step" }).tap();
  ok(L("prev step back to Grant"), (await page.getByRole("tab", { name: /Grant/ }).getAttribute("aria-selected")) === "true");
  await page.getByRole("button", { name: "Play the week" }).tap();
  await page.waitForTimeout(3500);
  ok(L("autoplay advances"), (await page.getByRole("tab", { name: /Read/ }).getAttribute("aria-selected")) === "true");
  await page.getByRole("button", { name: "Pause" }).tap();

  // Simulator
  const verdict = () => page.locator("#try [aria-live] .pill").first().innerText();
  await page.locator("#try").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "KS-1042 · Tomás 240" }).tap();
  ok(L("sim Tomás → needs OK"), (await verdict()).includes("Needs your OK"), await verdict());
  await page.getByRole("button", { name: "KS-1043 · new wallet" }).tap();
  ok(L("sim new wallet → blocked"), (await verdict()).includes("Blocked"));
  await page.getByRole("button", { name: "KS-1041 · Ana 120" }).tap();
  ok(L("sim Ana → approved"), (await verdict()).includes("Approved"));
  ok(L("sim shows calldata with tag"), (await page.locator("#try").innerText()).includes("altana,rails_desk,celo_yourcode"));
  await page.getByRole("button", { name: "Revoked" }).tap();
  ok(L("sim revoked → blocked"), (await verdict()).includes("Blocked"));
  await page.getByRole("button", { name: "Revoked" }).tap();
  await page.getByRole("button", { name: "Expired" }).tap();
  ok(L("sim expired → blocked"), (await verdict()).includes("Blocked"));
  await page.getByRole("button", { name: "Expired" }).tap();
  await page.getByRole("button", { name: "Paid before" }).tap();
  ok(L("sim duplicate → blocked"), (await verdict()).includes("Blocked"));
  await page.getByRole("button", { name: "Paid before" }).tap();
  await page.locator("#sim-amt").fill("600");
  ok(L("sim 600 → blocked by cap"), (await verdict()).includes("Blocked"));
  await page.locator("#sim-amt").fill("90");
  await page.locator("#try select").selectOption({ index: 4 });
  ok(L("sim unknown sender → blocked"), (await verdict()).includes("Blocked"));
  await noOverflow(page, L("landing after sim"));

  // Open the desk
  await page.getByRole("link", { name: "Open the app" }).last().tap();
  await page.waitForURL("**/app");
  await page.getByRole("button", { name: "Run payout agent" }).waitFor();
  await noOverflow(page, L("app inbox"));
  await smallTargets(page, L("app inbox"));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${devName}-app.png`, fullPage: true });
  ok(L("inbox shows 4 open"), (await page.locator("main").innerText()).includes("4 open invoices"));
  await page.getByRole("button", { name: "Run payout agent" }).tap();
  await page.getByRole("tab", { name: /Needs OK · 1/ }).waitFor();
  ok(L("agent run switches to Needs OK"), (await page.getByRole("tab", { name: /Needs OK/ }).getAttribute("aria-selected")) === "true");
  ok(L("toast shows summary"), (await page.getByRole("status").innerText()).includes("2 approved, 1 need your OK, 1 blocked"));
  await page.getByRole("button", { name: "Approve & pay" }).tap();
  await page.getByText("Nothing needs you right now.").waitFor();
  ok(L("approve clears queue"), true);
  await page.getByRole("button", { name: "See payouts" }).tap();
  const items = page.locator("main li.card");
  ok(L("Tomás paid in wBRL via Textile"), (await page.locator("main").innerText()).includes("wBRL"));
  ok(L("payouts list has 4"), (await items.count()) === 4, String(await items.count()));
  await items.first().locator("button").first().tap();
  ok(L("payout expands with calldata"), (await page.locator("main").innerText()).toLowerCase().includes("calldata built (dry run, not sent)"));
  await page.getByRole("button", { name: "Show" }).tap();
  ok(L("receipt chain shows"), (await page.locator("main").innerText()).includes("#0 · desk_created"));
  await noOverflow(page, L("app payouts"));

  // Inbox: add invoice + rerun
  await page.getByRole("tab", { name: "Inbox" }).tap();
  await page.getByRole("button", { name: "+ Add an invoice" }).tap();
  await page.getByPlaceholder("KS-1050").fill("KS-1050");
  await page.getByPlaceholder("75").fill("40");
  await page.getByRole("button", { name: "Add to inbox" }).tap();
  await page.getByText("1 open invoice ·").waitFor();
  await page.getByRole("button", { name: "Run payout agent" }).tap();
  await page.getByRole("tab", { name: "Payouts" }).waitFor();
  await page.waitForTimeout(300);
  ok(L("added invoice paid (dry run)"), (await page.locator("main").innerText()).includes("KS-1050"));

  // Session: granted → try → revoke → refused
  await page.getByRole("tab", { name: "Session" }).tap();
  ok(L("landing/app names Kestrel job"), (await page.locator("main").innerText()).includes("contractors"));
  await page.getByRole("button", { name: "Let the agent try a payout" }).tap();
  await page.getByText("Agent paid 1 USD₮").waitFor();
  await page.getByRole("button", { name: "Revoke session…" }).tap();
  await page.getByRole("button", { name: "Yes, revoke now" }).tap();
  await page.getByText("Session revoked.").waitFor();
  await page.getByRole("button", { name: "Let the agent try a payout" }).tap();
  await page.getByText("was refused").waitFor();
  ok(L("revoked session refuses agent"), (await page.locator("main").innerText()).includes("revoked"));
  ok(L("no fake revoke hash"), (await page.locator("main").innerText()).includes("no transaction was sent"));
  await noOverflow(page, L("app session"));
  await smallTargets(page, L("app session"));
  await page.getByRole("tab", { name: "Mandate" }).tap();
  await page.getByRole("button", { name: "Start a fresh desk" }).tap();
  await page.getByText("Fresh desk opened").waitFor();
  await page.getByRole("tab", { name: "Mandate" }).tap();

  // Mandate: save, bad save, revoke
  await page.getByRole("tab", { name: "Mandate" }).tap();
  await page.getByLabel("Needs your OK above (USD₮)").fill("200");
  await page.getByRole("button", { name: "Save mandate" }).tap();
  await page.getByText("Mandate saved").waitFor();
  ok(L("summary shows new review limit"), (await page.locator("main section").first().innerText()).includes("200"));
  allow400 = 1; // the next save is meant to fail validation
  await page.getByLabel("Weekly cap (USD₮)").fill("abc");
  await page.getByRole("button", { name: "Save mandate" }).tap();
  await page.getByText("Weekly cap must be").waitFor();
  ok(L("bad cap shows error"), true);
  await page.getByLabel("Weekly cap (USD₮)").fill("500");
  await page.getByRole("button", { name: "+ Add payee" }).tap();
  ok(L("add payee row"), (await page.getByLabel("Payee name").count()) === 4);
  await page.getByRole("button", { name: "Remove payee" }).tap();
  ok(L("remove payee row"), (await page.getByLabel("Payee name").count()) === 3);
  await noOverflow(page, L("app mandate"));
  await smallTargets(page, L("app mandate"));
  await page.getByRole("button", { name: "Revoke…" }).tap();
  await page.getByRole("button", { name: "Keep it" }).tap();
  await page.getByRole("button", { name: "Revoke…" }).tap();
  await page.getByRole("button", { name: "Yes, revoke now" }).tap();
  await page.getByText("Mandate revoked", { exact: true }).waitFor();
  ok(L("revoked pill"), (await page.locator("header").innerText()).includes("Revoked"));

  // Connect
  await page.getByRole("tab", { name: "Connect" }).tap();
  await page.getByRole("button", { name: "Reveal" }).tap();
  ok(L("agent key revealed"), (await page.locator("main").innerText()).includes("rd_agent_"));
  await page.getByRole("button", { name: "Copy key" }).tap();
  await page.waitForTimeout(200);
  ok(L("copy gives feedback"), (await page.getByRole("status").innerText()).length > 0);
  await noOverflow(page, L("app connect"));
  await smallTargets(page, L("app connect"));

  // Fresh desk + reload persists
  await page.getByRole("tab", { name: "Mandate" }).tap();
  await page.getByRole("button", { name: "Start a fresh desk" }).tap();
  await page.getByText("Fresh desk opened").waitFor();
  await page.getByRole("tab", { name: "Inbox" }).tap();
  ok(L("fresh desk has 4 open"), (await page.locator("main").innerText()).includes("4 open invoices"));
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Run payout agent" }).waitFor();
  ok(L("desk persists across reload"), (await page.locator("main").innerText()).includes("4 open invoices"));
  await page.getByRole("link", { name: "Rails Desk home" }).tap();
  await page.waitForURL(BASE + "/");
  ok(L("logo returns home"), true);

  ok(L("no console/page errors"), errors.length === 0, errors.join(" | "));
  await browser.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
