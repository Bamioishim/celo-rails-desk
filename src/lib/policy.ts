import { getAddress, isAddress, parseUnits, formatUnits, type Address } from "viem";
import { USDT } from "./celo";
import type { PayCurrency } from "./textile";

/**
 * The mandate a person grants their payout agent. The onchain half
 * (token contract, transfer() only, weekly cap, expiry) is mirrored into the
 * Altana session key, so the chain refuses anything outside it. The desk adds
 * the parts a contract allowlist cannot see: named payees, a per-payment
 * review limit, duplicate-invoice checks and receipts.
 */
/** currency: what the payee receives. Local stablecoins are bought on Textile FX from the approved USD₮ amount. */
export type Payee = { name: string; address: Address; role?: string; currency?: PayCurrency };

export type Mandate = {
  owner: string; // the named person or business the agent works for
  agentName: string;
  token: Address;
  weeklyCap: string; // decimal USD₮
  reviewLimit: string; // decimal USD₮; above this a person must OK it
  feeHeadroom: string; // decimal USD₮ kept for relay fees (they come out of the cap)
  payees: Payee[];
  expiresAt: string; // ISO date-time
  revokedAt: string | null;
};

export type Verdict = "approved" | "needs_ok" | "blocked";

export type ProposalInput = {
  invoiceId: string;
  payeeName: string;
  to: string;
  amount: string;
  memo?: string;
};

export type PolicyContext = {
  now: Date;
  spentThisWeek: bigint; // units already paid or reserved this UTC week
  seenInvoiceIds: Set<string>;
};

export type Decision = { verdict: Verdict; reasons: string[]; units: bigint | null; to: Address | null };

const D = USDT.decimals;

export function toUnits(amount: string): bigint | null {
  const s = String(amount ?? "").trim();
  if (!/^\d+(\.\d{1,6})?$/.test(s)) return null;
  try {
    return parseUnits(s, D);
  } catch {
    return null;
  }
}

export function fmt(units: bigint): string {
  const s = formatUnits(units, D);
  const [i, f = ""] = s.split(".");
  const ff = f.replace(/0+$/, "");
  return ff ? `${Number(i).toLocaleString("en-US")}.${ff.length === 1 ? ff + "0" : ff}` : Number(i).toLocaleString("en-US");
}

/** Start of the current week on the UTC clock (Monday 00:00 UTC). */
export function weekStartUtc(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d;
}

export function mandateState(m: Mandate, now: Date): "active" | "expired" | "revoked" {
  if (m.revokedAt) return "revoked";
  if (now.getTime() >= new Date(m.expiresAt).getTime()) return "expired";
  return "active";
}

export function validateMandate(m: Mandate): string[] {
  const errs: string[] = [];
  const cap = toUnits(m.weeklyCap);
  const review = toUnits(m.reviewLimit);
  const head = toUnits(m.feeHeadroom);
  if (cap === null || cap <= 0n) errs.push("Weekly cap must be a positive USD₮ amount.");
  if (review === null) errs.push("Review limit must be a USD₮ amount.");
  if (head === null) errs.push("Fee headroom must be a USD₮ amount.");
  if (cap !== null && head !== null && head >= cap) errs.push("Fee headroom must be smaller than the weekly cap.");
  if (Number.isNaN(new Date(m.expiresAt).getTime())) errs.push("Expiry must be a date.");
  if (!m.owner.trim()) errs.push("Name who the agent works for.");
  const seen = new Set<string>();
  for (const p of m.payees) {
    if (!p.name.trim()) errs.push("Every payee needs a name.");
    if (p.currency && !["USDT", "wBRL", "wARS"].includes(p.currency)) errs.push(`${p.name || "A payee"} has an unsupported payout currency.`);
    if (!isAddress(p.address)) errs.push(`${p.name || "A payee"} has an invalid Celo address.`);
    else if (seen.has(p.address.toLowerCase())) errs.push(`${p.name} repeats an address already on the list.`);
    else seen.add(p.address.toLowerCase());
  }
  if (m.payees.length > 50) errs.push("Keep the payee list to 50 or fewer.");
  return errs;
}

/**
 * Decide one payout. Order matters: hard stops first, then the cap, then the
 * review limit. Text the agent writes (memo) is data, never an instruction.
 */
export function decide(m: Mandate, p: ProposalInput, ctx: PolicyContext): Decision {
  const reasons: string[] = [];
  const state = mandateState(m, ctx.now);
  if (state === "revoked") return { verdict: "blocked", reasons: ["The mandate was revoked, so the agent can no longer pay anyone."], units: null, to: null };
  if (state === "expired") return { verdict: "blocked", reasons: [`The mandate expired on ${new Date(m.expiresAt).toUTCString().slice(5, 16)}.`], units: null, to: null };

  const units = toUnits(p.amount);
  if (units === null || units <= 0n) return { verdict: "blocked", reasons: ["The amount is not a valid USD₮ amount."], units: null, to: null };

  if (!isAddress(p.to ?? "")) return { verdict: "blocked", reasons: ["The payout address is not a valid Celo address."], units, to: null };
  const to = getAddress(p.to);

  const byAddress = m.payees.find((x) => x.address.toLowerCase() === to.toLowerCase());
  const byName = m.payees.find((x) => x.name.trim().toLowerCase() === (p.payeeName ?? "").trim().toLowerCase());
  if (!byAddress) {
    if (byName) {
      return {
        verdict: "blocked",
        reasons: [`The invoice names ${byName.name}, but the address ${short(to)} is not the one on file (${short(byName.address)}). Changed payout details are a classic invoice scam.`],
        units,
        to,
      };
    }
    return { verdict: "blocked", reasons: [`${p.payeeName || short(to)} is not on the payee list you approved.`], units, to };
  }

  const id = (p.invoiceId ?? "").trim();
  if (!id) return { verdict: "blocked", reasons: ["The invoice has no number, so it cannot be checked for duplicates."], units, to };
  if (ctx.seenInvoiceIds.has(id.toLowerCase())) return { verdict: "blocked", reasons: [`Invoice ${id} was already paid or is waiting, so paying it again would be a duplicate.`], units, to };

  const cap = toUnits(m.weeklyCap) ?? 0n;
  const head = toUnits(m.feeHeadroom) ?? 0n;
  const room = cap - head - ctx.spentThisWeek;
  if (units > room) {
    return {
      verdict: "blocked",
      reasons: [`${fmt(units)} would pass this week's cap: ${fmt(room > 0n ? room : 0n)} of ${fmt(cap)} USD₮ is left after ${fmt(head)} kept for fees.`],
      units,
      to,
    };
  }

  const review = toUnits(m.reviewLimit) ?? 0n;
  if (units > review) {
    reasons.push(`${fmt(units)} is above your ${fmt(review)} USD₮ review limit, so it waits for your OK.`);
    return { verdict: "needs_ok", reasons, units, to };
  }
  reasons.push(`${byAddress.name} is on your list, ${fmt(units)} is under the ${fmt(review)} review limit and inside the weekly cap.`);
  return { verdict: "approved", reasons, units, to };
}

export function short(a: string) {
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
