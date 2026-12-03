import "server-only";
import { formatUnits, getAddress, type Address } from "viem";
import { decide, fmt, mandateState, short, toUnits, validateMandate, weekStartUtc, type Mandate, type ProposalInput } from "../policy";
import { sampleInvoices, sampleMandate } from "../sample";
import type { DeskPublic, Invoice, Payout, Receipt } from "../types";
import { executePayout, runtimeStatus } from "./runtime";
import { createDeskFile, HttpError, newId, newKey, sha256, withDesk, type Desk } from "./store";

const GENESIS = "0".repeat(64);

export function fmtLocal(units: string) {
  return Number(formatUnits(BigInt(units), 18)).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function receiptHash(r: Omit<Receipt, "hash">) {
  return sha256(JSON.stringify([r.id, r.seq, r.at, r.kind, r.summary, r.ref, r.prevHash]));
}

function addReceipt(d: Desk, kind: Receipt["kind"], summary: string, ref: string | null = null): Receipt {
  const prev = d.receipts[d.receipts.length - 1];
  const base = { id: newId("rcpt"), seq: d.receipts.length, at: new Date().toISOString(), kind, summary, ref, prevHash: prev ? prev.hash : GENESIS };
  const r: Receipt = { ...base, hash: receiptHash(base) };
  d.receipts.push(r);
  return r;
}

export function verifyChain(receipts: Receipt[]): boolean {
  let prev = GENESIS;
  for (let i = 0; i < receipts.length; i++) {
    const r = receipts[i];
    if (r.seq !== i || r.prevHash !== prev) return false;
    const { hash, ...rest } = r;
    if (receiptHash(rest) !== hash) return false;
    prev = hash;
  }
  return true;
}

function spentThisWeek(d: Desk, now: Date, exceptId?: string): bigint {
  const start = weekStartUtc(now).getTime();
  let s = 0n;
  for (const p of d.payouts) {
    if (p.id === exceptId) continue;
    if (!["paid", "simulated", "waiting"].includes(p.status)) continue;
    const t = new Date(p.status === "waiting" ? p.createdAt : p.decidedAt ?? p.createdAt).getTime();
    if (t >= start && p.units) s += BigInt(p.units);
  }
  return s;
}

function seenInvoices(d: Desk, exceptId?: string): Set<string> {
  return new Set(
    d.payouts.filter((p) => p.id !== exceptId && ["paid", "simulated", "waiting"].includes(p.status)).map((p) => p.invoiceId.toLowerCase()),
  );
}

export function toPublic(d: Desk): DeskPublic {
  return {
    id: d.id,
    createdAt: d.createdAt,
    mandate: d.mandate,
    invoices: d.invoices,
    payouts: [...d.payouts].reverse(),
    receipts: [...d.receipts].reverse(),
    chainOk: verifyChain(d.receipts),
    spentThisWeek: fmt(spentThisWeek(d, new Date())),
    mode: runtimeStatus(),
  };
}

export async function createDesk() {
  const ownerKey = newKey("rd_owner");
  const agentKey = newKey("rd_agent");
  const now = new Date();
  const d: Desk = {
    id: newId("desk"),
    createdAt: now.toISOString(),
    ownerKeyHash: sha256(ownerKey),
    agentKeyHash: sha256(agentKey),
    mandate: sampleMandate(now),
    invoices: sampleInvoices().map((i) => ({ ...i, source: "inbox", status: "open", addedAt: now.toISOString() })),
    payouts: [],
    receipts: [],
    rev: 0,
  };
  addReceipt(d, "desk_created", `Desk opened for ${d.mandate.owner}.`);
  addReceipt(d, "mandate_set", mandateSummary(d.mandate));
  await createDeskFile(d);
  return { desk: toPublic(d), ownerKey, agentKey };
}

function mandateSummary(m: Mandate) {
  return `Mandate: ${m.weeklyCap} USD₮/week (${m.feeHeadroom} kept for fees), OK needed above ${m.reviewLimit}, ${m.payees.length} payees, expires ${m.expiresAt.slice(0, 10)}.`;
}

export async function setMandate(id: string, input: Partial<Mandate>) {
  return withDesk(id, (d) => {
    if (d.mandate.revokedAt) throw new HttpError(409, "This mandate was revoked. Open a new desk to grant a new one.");
    const next: Mandate = {
      ...d.mandate,
      owner: String(input.owner ?? d.mandate.owner).slice(0, 80),
      agentName: String(input.agentName ?? d.mandate.agentName).slice(0, 80),
      weeklyCap: String(input.weeklyCap ?? d.mandate.weeklyCap).trim(),
      reviewLimit: String(input.reviewLimit ?? d.mandate.reviewLimit).trim(),
      feeHeadroom: String(input.feeHeadroom ?? d.mandate.feeHeadroom).trim(),
      expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString?.() ?? d.mandate.expiresAt : d.mandate.expiresAt,
      payees: Array.isArray(input.payees)
        ? input.payees.map((p) => ({ name: String(p.name ?? "").slice(0, 60), role: p.role ? String(p.role).slice(0, 60) : undefined, address: String(p.address ?? "").trim() as Address, currency: p.currency && p.currency !== "USDT" ? p.currency : undefined }))
        : d.mandate.payees,
    };
    const errs = validateMandate(next);
    if (errs.length) throw new HttpError(400, errs.join(" "));
    next.payees = next.payees.map((p) => ({ ...p, address: getAddress(p.address) }));
    d.mandate = next;
    addReceipt(d, "mandate_set", mandateSummary(next));
    return toPublic(d);
  }).catch(rethrowDate);
}

function rethrowDate(e: unknown): never {
  if (e instanceof RangeError) throw new HttpError(400, "Expiry must be a date.");
  throw e;
}

export async function revoke(id: string) {
  return withDesk(id, (d) => {
    if (d.mandate.revokedAt) return toPublic(d);
    d.mandate.revokedAt = new Date().toISOString();
    for (const p of d.payouts) if (p.status === "waiting") {
      p.status = "refused";
      p.decidedAt = d.mandate.revokedAt;
      p.reasons = [...p.reasons, "Cancelled because the mandate was revoked."];
    }
    addReceipt(d, "revoke", "Mandate revoked. The agent's session can no longer pay anyone.");
    return toPublic(d);
  });
}

async function pay(d: Desk, p: Payout) {
  const payee = d.mandate.payees.find((x) => x.address.toLowerCase() === p.to.toLowerCase());
  const currency = payee?.currency ?? "USDT";
  const res = await executePayout(p.to as Address, BigInt(p.units!), currency);
  p.call = res.call;
  p.steps = res.steps;
  if (currency !== "USDT") {
    p.currency = currency;
    p.fx = res.fx ?? null;
  }
  p.decidedAt = new Date().toISOString();
  if (!res.ok) {
    p.status = "failed";
    p.tx = { mode: res.mode, error: res.error, tagCodes: res.tagCodes };
    addReceipt(d, "payout", `Payout for ${p.invoiceId} failed: ${res.error}`, p.id);
    return;
  }
  p.status = res.mode === "live" ? "paid" : "simulated";
  p.tx = res.mode === "live" ? { mode: "live", hash: res.hash, tagCodes: res.tagCodes } : { mode: "dry_run", tagCodes: res.tagCodes };
  addReceipt(
    d,
    "payout",
    res.mode === "live"
      ? p.fx
        ? `Paid ${p.payeeName} ${fmtLocal(p.fx.buyAmount)} ${p.currency}, bought with ${p.amount} USD₮ on Textile FX, on Celo (${res.hash}).`
        : `Paid ${p.amount} USD₮ to ${p.payeeName} on Celo (${res.hash}).`
      : p.fx && p.fx.buyAmount !== "0"
        ? `Dry run: ${p.amount} USD₮ → ${fmtLocal(p.fx.buyAmount)} ${p.currency} on Textile FX (preview rate ${p.fx.rate}), then to ${p.payeeName}. Built, tagged ${res.tagCodes.join(",")}, not sent.`
        : `Dry run: ${p.amount} USD₮ to ${p.payeeName} built, tagged ${res.tagCodes.join(",")}, not sent.`,
    p.id,
  );
}

export async function propose(id: string, input: ProposalInput, source: Invoice["source"]): Promise<Payout> {
  return withDesk(id, async (d) => {
    const clean: ProposalInput = {
      invoiceId: String(input.invoiceId ?? "").slice(0, 40),
      payeeName: String(input.payeeName ?? "").slice(0, 60),
      to: String(input.to ?? "").trim(),
      amount: String(input.amount ?? "").trim(),
      memo: String(input.memo ?? "").slice(0, 280),
    };
    const now = new Date();
    const dec = decide(d.mandate, clean, { now, spentThisWeek: spentThisWeek(d, now), seenInvoiceIds: seenInvoices(d) });
    const p: Payout = {
      id: newId("pay"),
      invoiceId: clean.invoiceId,
      payeeName: clean.payeeName,
      to: dec.to ?? clean.to,
      amount: clean.amount,
      units: dec.units === null ? null : dec.units.toString(),
      memo: clean.memo ?? "",
      verdict: dec.verdict,
      status: dec.verdict === "approved" ? "simulated" : dec.verdict === "needs_ok" ? "waiting" : "blocked",
      reasons: dec.reasons,
      createdAt: now.toISOString(),
      decidedAt: dec.verdict === "blocked" ? now.toISOString() : null,
      call: null,
      tx: null,
      receiptId: "",
    };
    const r = addReceipt(d, "proposal", `${clean.invoiceId || "Invoice"} · ${clean.payeeName || short(clean.to)} · ${clean.amount} USD₮ → ${labelVerdict(dec.verdict)}. ${dec.reasons[0]}`, p.id);
    p.receiptId = r.id;
    d.payouts.push(p);
    const inv = d.invoices.find((i) => i.invoiceId.toLowerCase() === clean.invoiceId.toLowerCase() && i.status === "open");
    if (inv) inv.status = "handled";
    else if (source === "agent_api") d.invoices.push({ invoiceId: clean.invoiceId, payeeName: clean.payeeName, to: clean.to, amount: clean.amount, memo: clean.memo ?? "", source, status: "handled", addedAt: now.toISOString() });
    if (dec.verdict === "approved") await pay(d, p);
    return p;
  });
}

export function labelVerdict(v: string) {
  return v === "approved" ? "approved" : v === "needs_ok" ? "needs your OK" : "blocked";
}

export async function decideWaiting(id: string, payoutId: string, decision: "approve" | "refuse") {
  return withDesk(id, async (d) => {
    const p = d.payouts.find((x) => x.id === payoutId);
    if (!p) throw new HttpError(404, "Payout not found.");
    if (p.status !== "waiting") throw new HttpError(409, `This payout is already ${p.status}.`);
    if (decision === "refuse") {
      p.status = "refused";
      p.decidedAt = new Date().toISOString();
      addReceipt(d, "decision", `You refused ${p.invoiceId} (${p.amount} USD₮ to ${p.payeeName}).`, p.id);
      return toPublic(d);
    }
    // Re-check everything except the review limit at the moment of approval.
    const now = new Date();
    const dec = decide({ ...d.mandate, reviewLimit: d.mandate.weeklyCap }, p, { now, spentThisWeek: spentThisWeek(d, now, p.id), seenInvoiceIds: seenInvoices(d, p.id) });
    if (dec.verdict === "blocked") {
      p.status = "blocked";
      p.decidedAt = now.toISOString();
      p.reasons = [...p.reasons, ...dec.reasons];
      addReceipt(d, "decision", `Your OK on ${p.invoiceId} was not enough: ${dec.reasons[0]}`, p.id);
      return toPublic(d);
    }
    addReceipt(d, "decision", `You approved ${p.invoiceId} (${p.amount} USD₮ to ${p.payeeName}).`, p.id);
    p.reasons = [...p.reasons, "You approved it."];
    await pay(d, p);
    return toPublic(d);
  });
}

export async function addInvoice(id: string, inv: Omit<Invoice, "source" | "status" | "addedAt">) {
  return withDesk(id, (d) => {
    const clean = {
      invoiceId: String(inv.invoiceId ?? "").trim().slice(0, 40),
      payeeName: String(inv.payeeName ?? "").trim().slice(0, 60),
      to: String(inv.to ?? "").trim(),
      amount: String(inv.amount ?? "").trim(),
      memo: String(inv.memo ?? "").slice(0, 280),
    };
    if (!clean.invoiceId) throw new HttpError(400, "Give the invoice a number.");
    if (toUnits(clean.amount) === null) throw new HttpError(400, "Amount must be a USD₮ amount like 75 or 75.50.");
    if (d.invoices.length >= 200) throw new HttpError(400, "Inbox is full.");
    d.invoices.push({ ...clean, source: "inbox", status: "open", addedAt: new Date().toISOString() });
    return toPublic(d);
  });
}

/** The payout agent's job: work through every open invoice in the inbox. */
export async function runAgent(id: string) {
  const { loadDesk } = await import("./store");
  const d = await loadDesk(id);
  if (!d) throw new HttpError(404, "Desk not found.");
  const open = d.invoices.filter((i) => i.status === "open");
  const results: Payout[] = [];
  for (const inv of open) {
    results.push(await propose(id, { invoiceId: inv.invoiceId, payeeName: inv.payeeName, to: inv.to, amount: inv.amount, memo: inv.memo }, "inbox"));
  }
  const after = await loadDesk(id);
  return { handled: results.length, results, desk: toPublic(after!) };
}

export { mandateState };
