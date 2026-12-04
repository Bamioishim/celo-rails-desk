"use client";

import { useEffect, useMemo, useState } from "react";
import { buildPayoutCall, CELO_EXPLORER, USDT } from "@/lib/celo";
import { decide, fmt, toUnits, short } from "@/lib/policy";
import { sampleAddress } from "@/lib/celo";
import { sampleInvoices, sampleMandate, SAMPLE_PAYEES } from "@/lib/sample";
import { Calldata, Verdict } from "./ui";

/* ------------------------------------------------------------------ */
/* How it works: five step cards that walk one real week               */
/* ------------------------------------------------------------------ */

const WEEK = [
  { id: "KS-1041", who: "Ana Ruiz", amt: 120, v: "approved", why: "On the list, under 150" },
  { id: "KS-1042", who: "Tomás Ferreira", amt: 240, v: "needs_ok", why: "Above the 150 review limit" },
  { id: "KS-1043", who: "“Ana Ruiz”, new wallet", amt: 120, v: "blocked", why: "Address is not the one on file" },
  { id: "KS-1044", who: "Priya Shah", amt: 90, v: "approved", why: "On the list, under 150" },
];

const STEPS = [
  { t: "Grant", h: "Kestrel signs one session for its agent", d: "The studio's Altana wallet grants the agent a session key. The chain will only let that key call USD₮.transfer, only up to 500 USD₮ a week, and only for 30 days. It does not know which address is the real payee: the desk checks that before anything is signed." },
  { t: "Read", h: "The agent reads this week's invoices", d: "Four invoices came in, 570 USD₮ in total. One of them asks to be paid to a new wallet, urgently, skipping the usual checks." },
  { t: "Check", h: "Every invoice gets a verdict", d: "The desk checks each one against the payees Kestrel approved, a 150 USD₮ review limit, duplicates and the weekly cap. Text in an invoice is treated as data, never as an instruction. This check runs in the desk, before signing." },
  { t: "Pay", h: "Approved invoices are paid on Celo", d: "The agent's session pays Ana and Priya from Kestrel's own wallet. Each transfer carries an ERC-8021 tag and lands on a hash-chained receipt. Tomás waits for one tap." },
  { t: "Revoke", h: "One transaction takes it all back", d: "If anything looks wrong, Kestrel revokes the session in one transaction. The very next payout attempt is refused, wherever the agent runs, because the account no longer accepts that key." },
];

export function StepFlow() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setI((x) => (x + 1) % STEPS.length), 3200);
    return () => clearTimeout(t);
  }, [auto, i]);
  const s = STEPS[i];
  const go = (n: number) => {
    setAuto(false);
    setI(n);
  };
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-5 border-b hairline" role="tablist" aria-label="How it works">
        {STEPS.map((x, n) => (
          <button
            key={x.t}
            role="tab"
            aria-selected={n === i}
            onClick={() => go(n)}
            className={`min-h-[56px] px-1 py-2 text-left sm:px-4 border-r last:border-r-0 hairline transition-colors ${n === i ? "bg-yellow text-white" : "hover:bg-black/5"}`}
          >
            <span className="block text-[13px] sm:text-sm font-semibold">{x.t}</span>
          </button>
        ))}
      </div>
      <div className="grid md:grid-cols-[1fr_1.15fr]">
        <div className="p-5 sm:p-8 border-b md:border-b-0 md:border-r hairline">
          <h3 className="font-serif text-2xl sm:text-3xl font-light leading-tight rise" key={s.t + "h"}>{s.h}</h3>
          <p className="mt-3 muted leading-relaxed rise" key={s.t + "d"}>{s.d}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={() => go((i + STEPS.length - 1) % STEPS.length)} aria-label="Previous step">←</button>
            <button className="btn btn-ghost" onClick={() => go((i + 1) % STEPS.length)} aria-label="Next step">Next step →</button>
            <button className="btn btn-ghost" onClick={() => setAuto((a) => !a)} aria-pressed={auto}>{auto ? "Pause" : "Play the week"}</button>
          </div>
        </div>
        <div className="p-5 sm:p-8 bg-[#fbf8f2] min-h-[300px]">
          <StepVisual i={i} />
        </div>
      </div>
    </div>
  );
}

function Meter({ used, cap, head = 5 }: { used: number; cap: number; head?: number }) {
  const pct = Math.min(100, (used / cap) * 100);
  const headPct = (head / cap) * 100;
  return (
    <div>
      <div className="flex justify-between text-xs muted mb-1.5">
        <span>This week</span>
        <span className="font-mono">{used} / {cap} USD₮</span>
      </div>
      <div className="relative h-2.5 rounded-full bg-black/10 overflow-hidden">
        <div className="absolute inset-y-0 left-0 bg-yellow transition-all duration-500" style={{ width: pct + "%" }} />
        <div className="absolute inset-y-0 right-0 bg-orange/40" style={{ width: headPct + "%" }} title="Kept for relay fees" />
      </div>
    </div>
  );
}

function StepVisual({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="rise space-y-3 font-mono text-[13px]">
        <p className="eyebrow">grantSession · Celo 42220</p>
        {[
          ["wallet", "Kestrel Studio (Altana)"],
          ["calls", "USD₮ · transfer(address,uint256)"],
          ["spend", "500 USD₮ / week"],
          ["expiry", "30 days"],
          ["revocable", "1 transaction"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b hairline pb-2">
            <span className="faint">{k}</span>
            <span className="text-right">{v}</span>
          </div>
        ))}
      </div>
    );
  if (i === 1)
    return (
      <div className="rise space-y-2">
        <p className="eyebrow mb-3">Inbox · 4 invoices · 570 USD₮</p>
        {WEEK.map((w) => (
          <div key={w.id} className="flex items-center justify-between gap-3 rounded-xl border hairline px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm truncate">{w.who}</p>
              <p className="font-mono text-[11px] faint">{w.id}</p>
            </div>
            <span className="font-mono text-sm">{w.amt}</span>
          </div>
        ))}
      </div>
    );
  if (i === 2)
    return (
      <div className="space-y-2">
        <p className="eyebrow mb-3">Verdicts</p>
        {WEEK.map((w, n) => (
          <div key={w.id} className="rise flex items-center justify-between gap-3 rounded-xl border hairline px-3 py-2.5" style={{ animationDelay: n * 120 + "ms" }}>
            <div className="min-w-0">
              <p className="text-sm truncate">{w.who} · <span className="font-mono">{w.amt}</span></p>
              <p className="text-[11px] faint">{w.why}</p>
            </div>
            <Verdict v={w.v} />
          </div>
        ))}
      </div>
    );
  if (i === 3)
    return (
      <div className="rise space-y-4">
        <Meter used={210} cap={500} />
        <div className="space-y-2 font-mono text-xs">
          <div className="flex justify-between rounded-xl border hairline px-3 py-2.5"><span>→ Ana Ruiz</span><span className="text-green">120 USD₮ · tagged</span></div>
          <div className="flex justify-between rounded-xl border hairline px-3 py-2.5"><span>→ Priya Shah</span><span className="text-green">90 USD₮ · tagged</span></div>
          <div className="flex justify-between rounded-xl border border-yellow/40 px-3 py-2.5"><span>Tomás Ferreira</span><span className="text-yellow">240 · waiting for you</span></div>
        </div>
        <p className="text-xs faint">Tag on each transfer: <span className="font-mono text-yellow">altana,rails_desk,celo_…</span></p>
      </div>
    );
  return (
    <div className="rise space-y-4">
      <div className="rounded-xl border border-orange/40 p-4">
        <p className="font-mono text-xs text-orange">revokeSession · one transaction</p>
        <p className="mt-2 text-sm">The session&apos;s authority is removed from Kestrel&apos;s Altana account on Celo.</p>
      </div>
      <div className="rounded-xl border hairline p-4 font-mono text-xs space-y-1">
        <p className="faint">next payout attempt</p>
        <p className="text-orange">✕ refused: the account no longer accepts this key</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The catch: KS-1043 blocked before signing, then the owner revokes   */
/* ------------------------------------------------------------------ */

export type Proof = { label: string; hash: string | null; note: string };

const KS1043 = sampleInvoices()[2];

export function CaughtThenRevoked({ proofs }: { proofs: Proof[] }) {
  const m = useMemo(() => sampleMandate(new Date("2026-12-03T12:00:00Z")), []);
  const onFile = m.payees.find((p) => p.name === KS1043.payeeName)!;
  const d = decide(m, KS1043, { now: new Date("2026-12-03T12:00:00Z"), spentThisWeek: 0n, seenInvoiceIds: new Set() });
  const [revoked, setRevoked] = useState(false);
  const after = decide({ ...m, revokedAt: "2026-12-03T12:05:00Z" }, { invoiceId: "KS-1044", payeeName: "Priya Shah", to: m.payees[2].address, amount: "90", memo: "" }, { now: new Date("2026-12-03T12:06:00Z"), spentThisWeek: 0n, seenInvoiceIds: new Set() });
  return (
    <div className="card overflow-hidden grid md:grid-cols-2">
      <div className="p-5 sm:p-8 space-y-4 border-b md:border-b-0 md:border-r hairline">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">{KS1043.invoiceId} · {KS1043.payeeName} · {KS1043.amount} USD₮</p>
          <Verdict v={d.verdict} />
        </div>
        <p className="font-serif text-xl sm:text-2xl font-light leading-snug">&ldquo;{KS1043.memo}&rdquo;</p>
        <div className="space-y-1 font-mono text-xs">
          <div className="flex justify-between gap-4 border-b hairline pb-2"><span className="faint">address on file</span><span>{short(onFile.address)}</span></div>
          <div className="flex justify-between gap-4 border-b hairline pb-2"><span className="faint">invoice asks for</span><span className="text-orange">{short(KS1043.to)}</span></div>
        </div>
        <p className="text-sm muted leading-relaxed">{d.reasons[0]}</p>
        <div className="rounded-xl border border-orange/30 p-4 text-sm muted">Nothing is signed. The session key never sees this payout.</div>
        <p className="text-xs faint leading-relaxed">This check runs in the desk, before signing. Altana&apos;s onchain session limits which token contract the agent can call, how much it can spend a week and when it expires. It does not know which address is the real Ana.</p>
      </div>
      <div className="p-5 sm:p-8 space-y-4 bg-[#fbf8f2]">
        <p className="eyebrow">Then the owner revokes</p>
        {revoked ? (
          <div className="rise space-y-3">
            <div className="rounded-xl border border-orange/40 p-4">
              <p className="font-mono text-xs text-orange">revokeSession · one transaction</p>
              <p className="mt-2 text-sm">The session&apos;s authority is removed from Kestrel&apos;s Altana account on Celo.</p>
            </div>
            <div className="rounded-xl border hairline p-4 font-mono text-xs space-y-1">
              <p className="faint">next payout: KS-1044 · Priya Shah · 90 USD₮</p>
              <p className="text-orange">✕ {after.reasons[0]}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm muted leading-relaxed">Kestrel doesn&apos;t trust this week&apos;s inbox. One transaction from the owner&apos;s wallet takes the agent&apos;s session back, and the next payout is refused.</p>
        )}
        <button className="btn btn-ghost" onClick={() => setRevoked((r) => !r)} aria-pressed={revoked}>{revoked ? "Undo" : "Revoke the session"}</button>
        <div className="space-y-2 pt-2">
          <p className="eyebrow">Onchain proof · Celo mainnet</p>
          {proofs.map((p) => (
            <div key={p.label} className="flex items-center justify-between gap-3 rounded-xl border hairline px-3 py-2.5 text-xs">
              <span>{p.label}</span>
              {p.hash ? (
                <a className="font-mono underline inline-flex items-center min-h-[32px]" href={`${CELO_EXPLORER}/tx/${p.hash}`} target="_blank" rel="noreferrer">{short(p.hash)}</a>
              ) : (
                <span className="faint text-right">{p.note}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Try the rules: the same policy code the server runs                 */
/* ------------------------------------------------------------------ */

const WHO = [
  ...SAMPLE_PAYEES.map((p) => ({ key: p.name, label: `${p.name} · ${p.role}`, name: p.name, to: p.address })),
  { key: "ana-new", label: "“Ana Ruiz” · new wallet", name: "Ana Ruiz", to: sampleAddress("ana-new-bank") },
  { key: "stranger", label: "Unknown sender", name: "Billing Dept", to: sampleAddress("stranger") },
];

const PRESETS = [
  { label: "KS-1041 · Ana 120", who: 0, amt: "120" },
  { label: "KS-1042 · Tomás 240", who: 1, amt: "240" },
  { label: "KS-1043 · new wallet", who: 3, amt: "120" },
  { label: "KS-1044 · Priya 90", who: 2, amt: "90" },
];

export function Simulator() {
  const base = useMemo(() => sampleMandate(new Date("2026-12-03T12:00:00Z")), []);
  const [who, setWho] = useState(3);
  const [amt, setAmt] = useState("120");
  const [spent, setSpent] = useState(0);
  const [review, setReview] = useState(150);
  const [expired, setExpired] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [dup, setDup] = useState(false);

  const w = WHO[who];
  const now = expired ? new Date(new Date(base.expiresAt).getTime() + 3600_000) : new Date("2026-12-03T12:00:00Z");
  const mandate = { ...base, reviewLimit: String(review), revokedAt: revoked ? now.toISOString() : null };
  const units = toUnits(amt);
  const d = decide(mandate, { invoiceId: "KS-2001", payeeName: w.name, to: w.to, amount: amt, memo: "" }, {
    now,
    spentThisWeek: BigInt(spent) * 10n ** 6n,
    seenInvoiceIds: new Set(dup ? ["ks-2001"] : []),
  });
  const call = d.units && d.to && d.verdict !== "blocked" ? buildPayoutCall(d.to, d.units, "celo_yourcode") : null;
  const after = spent + (d.verdict !== "blocked" && units ? Number(fmt(units).replace(/,/g, "")) : 0);

  return (
    <div className="card overflow-hidden grid lg:grid-cols-2">
      <div className="p-5 sm:p-8 space-y-5 border-b lg:border-b-0 lg:border-r hairline">
        <div>
          <p className="eyebrow mb-2">This week&apos;s invoices</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => { setWho(p.who); setAmt(p.amt); setDup(false); }}
                className={`min-h-[40px] px-3 rounded-full text-xs font-medium border transition-colors ${who === p.who && amt === p.amt ? "bg-ink text-white border-ink" : "hairline hover:bg-black/5"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="text-sm muted">Pay to</span>
          <select className="field mt-1.5" value={who} onChange={(e) => setWho(Number(e.target.value))}>
            {WHO.map((x, n) => (
              <option key={x.key} value={n}>{x.label}</option>
            ))}
          </select>
          <span className="block mt-1 font-mono text-[11px] faint">{short(w.to)}</span>
        </label>
        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="sim-amt" className="text-sm muted">Amount (USD₮)</label>
            <input id="sim-amt" inputMode="decimal" className="field !w-28 text-right font-mono" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} />
          </div>
          <input aria-label="Amount slider" type="range" min={0} max={600} step={5} value={Number(amt) || 0} onChange={(e) => setAmt(e.target.value)} />
        </div>
        <div>
          <div className="flex justify-between text-sm"><span className="muted">Already paid this week</span><span className="font-mono">{spent} USD₮</span></div>
          <input aria-label="Already paid this week" type="range" min={0} max={500} step={5} value={spent} onChange={(e) => setSpent(Number(e.target.value))} />
        </div>
        <div>
          <div className="flex justify-between text-sm"><span className="muted">Review limit</span><span className="font-mono">{review} USD₮</span></div>
          <input aria-label="Review limit" type="range" min={0} max={500} step={10} value={review} onChange={(e) => setReview(Number(e.target.value))} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["Expired", expired, setExpired],
            ["Revoked", revoked, setRevoked],
            ["Paid before", dup, setDup],
          ].map(([l, v, set]) => (
            <button
              key={l as string}
              aria-pressed={v as boolean}
              onClick={() => (set as (b: boolean) => void)(!(v as boolean))}
              className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors ${v ? "bg-orange text-white border-orange" : "hairline hover:bg-black/5"}`}
            >
              {l as string}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 sm:p-8 bg-[#fbf8f2] space-y-5" aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Desk verdict</p>
          <Verdict v={d.verdict} />
        </div>
        <p className="font-serif text-xl sm:text-2xl font-light leading-snug">{d.reasons[0]}</p>
        <Meter used={Math.min(after, 500)} cap={500} />
        {call ? (
          <div>
            <p className="eyebrow mb-2">{d.verdict === "approved" ? "What the agent sends" : "What it sends after your OK"}</p>
            <Calldata data={call.data} />
            <p className="mt-2 text-[11px] faint">To {USDT.symbol} at {short(USDT.address)} on Celo. <span className="font-mono">celo_yourcode</span> becomes your issued code.</p>
          </div>
        ) : (
          <div className="rounded-xl border border-orange/30 p-4 text-sm muted">Nothing is signed. The session key never sees this payout.</div>
        )}
      </div>
    </div>
  );
}
