"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fmt, mandateState, short, toUnits, type Mandate, type Payee } from "@/lib/policy";
import { txUrl, addressUrl, USDT } from "@/lib/celo";
import { CURRENCY_LABEL, type PayCurrency } from "@/lib/textile";
import type { DeskPublic, Payout } from "@/lib/types";
import { Calldata, Logo, Verdict } from "./ui";

type Keys = { deskId: string; ownerKey: string; agentKey: string };
const LS = "rails-desk-celo:keys";
type Tab = "inbox" | "review" | "payouts" | "session" | "mandate" | "connect";

const SNAP = "rails-desk-celo:snapshot";

async function api<T>(path: string, key: string | null, init?: RequestInit): Promise<T> {
  // Sealed copy of this desk, so any server instance can pick it up (see store.ts).
  const snap = key ? localStorage.getItem(SNAP) : null;
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...(snap ? { "X-Desk-Snapshot": snap } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  const fresh = (data as { snapshot?: string }).snapshot;
  if (fresh) localStorage.setItem(SNAP, fresh);
  return data as T;
}

export default function DeskApp() {
  const [keys, setKeys] = useState<Keys | null>(null);
  const [desk, setDesk] = useState<DeskPublic | null>(null);
  const [tab, setTab] = useState<Tab>("inbox");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const say = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4200);
  }, []);

  const openNew = useCallback(async () => {
    const r = await api<{ desk: DeskPublic; ownerKey: string; agentKey: string }>("/api/v1/desks", null, { method: "POST" });
    const k = { deskId: r.desk.id, ownerKey: r.ownerKey, agentKey: r.agentKey };
    localStorage.setItem(LS, JSON.stringify(k));
    setKeys(k);
    setDesk(r.desk);
    setTab("inbox");
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const raw = localStorage.getItem(LS);
        if (raw) {
          const k = JSON.parse(raw) as Keys;
          try {
            const r = await api<{ desk: DeskPublic }>("/api/v1/desk", k.ownerKey);
            setKeys(k);
            setDesk(r.desk);
            return;
          } catch {
            /* desk gone: open a new one */
          }
        }
        await openNew();
      } catch (e) {
        say("err", e instanceof Error ? e.message : "Could not open a desk.");
      }
    })();
  }, [openNew, say]);

  const run = async (label: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      say("err", e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  };

  const waiting = desk?.payouts.filter((p) => p.status === "waiting") ?? [];

  if (!desk || !keys)
    return (
      <div className="min-h-screen grid place-items-center grid-bg">
        <p className="muted">Opening your desk…</p>
        {toast && <Toast t={toast} />}
      </div>
    );

  const state = mandateState(desk.mandate, new Date());
  const tabs: [Tab, string][] = [
    ["inbox", "Inbox"],
    ["review", `Needs OK${waiting.length ? ` · ${waiting.length}` : ""}`],
    ["payouts", "Payouts"],
    ["session", "Session"],
    ["mandate", "Mandate"],
    ["connect", "Connect"],
  ];

  return (
    <div className="min-h-screen grid-bg pb-24">
      <header className="sticky top-0 z-30 bg-[#f6f1e9]/90 backdrop-blur-md border-b hairline">
        <div className="mx-auto max-w-5xl px-4 flex items-center justify-between h-14 gap-3">
          <Logo small />
          <div className="flex items-center gap-2">
            <span className={`pill ${desk.mode.mode === "live" ? "v-approved" : "v-neutral"}`}>{desk.mode.mode === "live" ? "Live · Celo" : "Dry run"}</span>
            <span className={`pill ${state === "active" ? "v-approved" : "v-blocked"}`}>{state === "active" ? "Mandate active" : state === "revoked" ? "Revoked" : "Expired"}</span>
          </div>
        </div>
        <nav className="mx-auto max-w-5xl px-2 sm:px-4 overflow-x-auto" aria-label="Desk sections">
          <div className="flex gap-1 min-w-max" role="tablist">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`min-h-[44px] px-3.5 text-sm font-medium border-b-2 transition-colors ${tab === id ? "border-yellow text-ink" : "border-transparent muted hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 space-y-6">
        <Summary desk={desk} />
        {tab === "inbox" && <Inbox desk={desk} busy={busy} onRun={() => run("agent", async () => {
          const r = await api<{ handled: number; results: Payout[]; desk: DeskPublic }>("/api/v1/agent/run", keys.agentKey, { method: "POST" });
          setDesk(r.desk);
          const c = (v: string) => r.results.filter((x) => x.verdict === v).length;
          say("ok", r.handled ? `Agent handled ${r.handled}: ${c("approved")} approved, ${c("needs_ok")} need your OK, ${c("blocked")} blocked.` : "No open invoices. Add one below.");
          if (r.results.some((x) => x.verdict === "needs_ok")) setTab("review");
          else if (r.handled) setTab("payouts");
        })} onAdd={(inv) => run("add", async () => {
          const r = await api<{ desk: DeskPublic }>("/api/v1/desk/invoices", keys.ownerKey, { method: "POST", body: JSON.stringify(inv) });
          setDesk(r.desk);
          say("ok", `Invoice ${inv.invoiceId} added to the inbox.`);
        })} />}
        {tab === "review" && <Review waiting={waiting} busy={busy} onDecide={(id, decision) => run(id, async () => {
          const r = await api<{ desk: DeskPublic }>(`/api/v1/proposals/${id}/decision`, keys.ownerKey, { method: "POST", body: JSON.stringify({ decision }) });
          setDesk(r.desk);
          const p = r.desk.payouts.find((x) => x.id === id);
          say(p?.status === "blocked" ? "err" : "ok", p?.status === "blocked" ? p.reasons[p.reasons.length - 1] : decision === "approve" ? `Approved ${p?.invoiceId}.` : `Refused ${p?.invoiceId}.`);
        })} goPayouts={() => setTab("payouts")} />}
        {tab === "payouts" && <Payouts desk={desk} />}
        {tab === "session" && <SessionPanel desk={desk} busy={busy}
          onRevoke={() => run("revoke", async () => {
            const r = await api<{ desk: DeskPublic }>("/api/v1/desk/revoke", keys.ownerKey, { method: "POST" });
            setDesk(r.desk);
            say("ok", "Session revoked. The agent can no longer pay anyone.");
          })}
          onTry={() => run("try", async () => {
            const p0 = desk.mandate.payees[0];
            const p = await api<Payout>("/api/v1/proposals", keys.agentKey, { method: "POST", body: JSON.stringify({ invoiceId: "TEST-" + Date.now().toString(36).toUpperCase(), payeeName: p0.name, to: p0.address, amount: "1", memo: "Agent test payout" }) });
            const r = await api<{ desk: DeskPublic }>("/api/v1/desk", keys.ownerKey);
            setDesk(r.desk);
            say(p.status === "blocked" ? "err" : "ok", p.status === "blocked" ? `Agent tried to pay 1 USD₮ and was refused: ${p.reasons[0]}` : "Agent paid 1 USD₮ inside its limits (dry run, nothing sent).");
          })}
        />}
        {tab === "mandate" && <MandateEditor desk={desk} busy={busy}
          onSave={(m) => run("save", async () => {
            const r = await api<{ desk: DeskPublic }>("/api/v1/desk/mandate", keys.ownerKey, { method: "PUT", body: JSON.stringify(m) });
            setDesk(r.desk);
            say("ok", "Mandate saved. A receipt was added.");
          })}
          onRevoke={() => run("revoke", async () => {
            const r = await api<{ desk: DeskPublic }>("/api/v1/desk/revoke", keys.ownerKey, { method: "POST" });
            setDesk(r.desk);
            say("ok", "Mandate revoked. The agent can no longer pay anyone.");
          })}
          onFresh={() => run("fresh", async () => {
            await openNew();
            say("ok", "Fresh desk opened with the sample inbox.");
          })}
        />}
        {tab === "connect" && <Connect desk={desk} keys={keys} say={say} />}
      </main>
      {toast && <Toast t={toast} />}
    </div>
  );
}

function Toast({ t }: { t: { kind: "ok" | "err"; text: string } }) {
  return (
    <div role="status" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-[max(1rem,env(safe-area-inset-bottom))] w-[calc(100%-2rem)] max-w-md rise">
      <div className={`rounded-2xl px-4 py-3 text-sm shadow-2xl border ${t.kind === "ok" ? "bg-[#f1f7ee] border-green/40" : "bg-[#fbeee9] border-orange/50"}`}>{t.text}</div>
    </div>
  );
}

function Summary({ desk }: { desk: DeskPublic }) {
  const m = desk.mandate;
  const cap = Number(m.weeklyCap);
  const spent = Number(desk.spentThisWeek.replace(/,/g, ""));
  const pct = cap ? Math.min(100, (spent / cap) * 100) : 0;
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Working for</p>
          <h1 className="font-serif text-3xl font-light leading-tight truncate">{m.owner}</h1>
          <p className="text-sm muted">{m.agentName} pays {m.payees.length} contractors in {USDT.symbol} on Celo, up to {m.weeklyCap} {USDT.symbol} a week.</p>
        </div>
        <div className="text-right">
          <p className="font-serif text-3xl font-light">{desk.spentThisWeek}<span className="text-base muted"> / {m.weeklyCap}</span></p>
          <p className="text-xs muted">USD₮ used this week</p>
        </div>
      </div>
      <div className="mt-4 h-2 rounded-full bg-black/10 overflow-hidden"><div className="h-full bg-yellow transition-all duration-500" style={{ width: pct + "%" }} /></div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs muted">
        <span>OK needed above <b className="text-ink">{m.reviewLimit}</b></span>
        <span><b className="text-ink">{m.payees.length}</b> payees</span>
        <span>Expires <b className="text-ink">{new Date(m.expiresAt).toUTCString().slice(5, 16)}</b></span>
        <span>Receipts chain <b className={desk.chainOk ? "text-green" : "text-orange"}>{desk.chainOk ? "intact" : "broken"}</b></span>
      </div>
    </section>
  );
}

type NewInvoice = { invoiceId: string; payeeName: string; to: string; amount: string; memo: string };

function Inbox({ desk, busy, onRun, onAdd }: { desk: DeskPublic; busy: string | null; onRun: () => void; onAdd: (i: NewInvoice) => void }) {
  const open = desk.invoices.filter((i) => i.status === "open");
  const handled = desk.invoices.filter((i) => i.status === "handled");
  const byInvoice = useMemo(() => new Map(desk.payouts.map((p) => [p.invoiceId, p] as const)), [desk.payouts]);
  const [adding, setAdding] = useState(false);
  const firstPayee = desk.mandate.payees[0];
  const [f, setF] = useState<NewInvoice>({ invoiceId: "", payeeName: firstPayee?.name ?? "", to: firstPayee?.address ?? "", amount: "", memo: "" });
  const total = open.reduce((s, i) => s + (toUnits(i.amount) ?? 0n), 0n);

  return (
    <section className="space-y-4">
      <div className="card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-semibold">{open.length ? `${open.length} open invoice${open.length > 1 ? "s" : ""} · ${fmt(total)} USD₮` : "Inbox is clear"}</p>
          <p className="text-sm muted">The payout agent checks each one against your mandate, pays what is allowed and holds the rest.</p>
        </div>
        <button className="btn btn-yellow shrink-0" onClick={onRun} disabled={!!busy || open.length === 0}>{busy === "agent" ? "Agent working…" : "Run payout agent"}</button>
      </div>

      <ul className="space-y-2">
        {open.map((i) => (
          <li key={i.invoiceId} className="card p-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium truncate">{i.payeeName} <span className="font-mono text-xs faint">{i.invoiceId}</span></p>
              <p className="text-sm muted line-clamp-2">{i.memo}</p>
              <p className="font-mono text-[11px] faint mt-1">to {short(i.to)}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono">{i.amount}</p>
              <span className="pill v-neutral mt-1">Open</span>
            </div>
          </li>
        ))}
      </ul>

      {handled.length > 0 && (
        <div>
          <p className="eyebrow mb-2">Handled by the agent</p>
          <ul className="space-y-2">
            {handled.slice().reverse().map((i) => {
              const p = byInvoice.get(i.invoiceId);
              return (
                <li key={i.invoiceId + i.addedAt} className="card p-4 flex items-start justify-between gap-3 opacity-90">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{i.payeeName} <span className="font-mono text-xs faint">{i.invoiceId}</span></p>
                    {p && <p className="text-sm muted">{p.reasons[p.reasons.length - 1]}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono">{i.amount}</p>
                    {p && <div className="mt-1"><Verdict v={p.status} /></div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="card p-5">
        {!adding ? (
          <button className="btn btn-ghost w-full sm:w-auto" onClick={() => setAdding(true)}>+ Add an invoice</button>
        ) : (
          <form
            className="grid sm:grid-cols-2 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onAdd(f);
              setF({ ...f, invoiceId: "", amount: "", memo: "" });
              setAdding(false);
            }}
          >
            <label className="text-sm muted">Invoice number<input required className="field mt-1" value={f.invoiceId} onChange={(e) => setF({ ...f, invoiceId: e.target.value })} placeholder="KS-1050" /></label>
            <label className="text-sm muted">Amount (USD₮)<input required inputMode="decimal" className="field mt-1 font-mono" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="75" /></label>
            <label className="text-sm muted">From
              <select className="field mt-1" value={desk.mandate.payees.findIndex((p) => p.address === f.to)} onChange={(e) => {
                const n = Number(e.target.value);
                const p = desk.mandate.payees[n];
                setF({ ...f, payeeName: p ? p.name : f.payeeName, to: p ? p.address : f.to });
              }}>
                {desk.mandate.payees.map((p, n) => <option key={p.address} value={n}>{p.name}</option>)}
                <option value={-1}>Someone else (type below)</option>
              </select>
            </label>
            <label className="text-sm muted">Payee name<input required className="field mt-1" value={f.payeeName} onChange={(e) => setF({ ...f, payeeName: e.target.value })} /></label>
            <label className="text-sm muted sm:col-span-2">Pay to address<input required className="field mt-1 font-mono text-sm" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value.trim() })} placeholder="0x…" /></label>
            <label className="text-sm muted sm:col-span-2">Memo<input className="field mt-1" value={f.memo} onChange={(e) => setF({ ...f, memo: e.target.value })} placeholder="What the invoice is for" /></label>
            <div className="sm:col-span-2 flex gap-2">
              <button type="submit" className="btn btn-yellow" disabled={!!busy}>Add to inbox</button>
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function Review({ waiting, busy, onDecide, goPayouts }: { waiting: Payout[]; busy: string | null; onDecide: (id: string, d: "approve" | "refuse") => void; goPayouts: () => void }) {
  if (!waiting.length)
    return (
      <section className="card p-8 text-center">
        <p className="font-serif text-2xl font-light">Nothing needs you right now.</p>
        <p className="mt-2 muted text-sm">Payouts above your review limit land here.</p>
        <button className="btn btn-ghost mt-5" onClick={goPayouts}>See payouts</button>
      </section>
    );
  return (
    <section className="space-y-3">
      {waiting.map((p) => (
        <article key={p.id} className="card p-5 border-yellow/40">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold truncate">{p.payeeName} · <span className="font-mono">{p.amount} USD₮</span></p>
              <p className="font-mono text-xs faint">{p.invoiceId} · to {short(p.to)}</p>
            </div>
            <Verdict v="waiting" />
          </div>
          <p className="mt-3 text-sm muted">{p.memo}</p>
          <p className="mt-2 text-sm">{p.reasons[0]}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button className="btn btn-yellow" disabled={!!busy} onClick={() => onDecide(p.id, "approve")}>{busy === p.id ? "Working…" : "Approve & pay"}</button>
            <button className="btn btn-ghost" disabled={!!busy} onClick={() => onDecide(p.id, "refuse")}>Refuse</button>
          </div>
        </article>
      ))}
    </section>
  );
}

function Payouts({ desk }: { desk: DeskPublic }) {
  const [open, setOpen] = useState<string | null>(null);
  const [showChain, setShowChain] = useState(false);
  return (
    <section className="space-y-4">
      {desk.payouts.length === 0 && <div className="card p-8 text-center muted">No payouts yet. Run the payout agent from the Inbox.</div>}
      <ul className="space-y-2">
        {desk.payouts.map((p) => (
          <li key={p.id} className="card">
            <button className="w-full text-left p-4 flex items-start justify-between gap-3 min-h-[64px]" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
              <div className="min-w-0">
                <p className="font-medium truncate">{p.payeeName || short(p.to)} · <span className="font-mono">{p.amount}</span>{p.currency && p.currency !== "USDT" && <span className="text-yellow text-sm"> → {p.currency}</span>}</p>
                <p className="text-sm muted line-clamp-2">{p.reasons[p.reasons.length - 1]}</p>
              </div>
              <div className="shrink-0 text-right space-y-1">
                <Verdict v={p.status} />
                <p className="font-mono text-[11px] faint">{p.invoiceId}</p>
              </div>
            </button>
            {open === p.id && (
              <div className="px-4 pb-4 space-y-3 border-t hairline pt-3 rise">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="faint">Pay to</dt><dd className="font-mono break-hex"><a className="underline decoration-white/20" href={addressUrl(p.to)} target="_blank" rel="noreferrer">{p.to}</a></dd>
                  <dt className="faint">Memo</dt><dd className="muted">{p.memo || "—"}</dd>
                  <dt className="faint">Why</dt><dd className="muted">{p.reasons.join(" ")}</dd>
                  {p.tx?.tagCodes && <><dt className="faint">Tag</dt><dd className="font-mono text-yellow">{p.tx.tagCodes.join(",")}</dd></>}
                  {p.tx?.hash && <><dt className="faint">Tx</dt><dd><a className="font-mono text-yellow break-hex" href={txUrl(p.tx.hash)} target="_blank" rel="noreferrer">{p.tx.hash} ↗</a></dd></>}
                  {p.tx?.error && <><dt className="faint">Error</dt><dd className="text-orange">{p.tx.error}</dd></>}
                </dl>
                {p.fx && <FxBlock p={p} />}
                {p.steps && p.steps.length > 1 && (
                  <ol className="space-y-1 text-xs">
                    {p.steps.map((st, k) => (
                      <li key={k} className="flex gap-2"><span className="faint">→</span><span className="muted">{st.label} <a className="font-mono faint underline decoration-white/20" href={addressUrl(st.to)} target="_blank" rel="noreferrer">{short(st.to)}</a></span></li>
                    ))}
                  </ol>
                )}
                {p.call ? (
                  <div>
                    <p className="eyebrow mb-2">{p.tx?.mode === "live" ? "Calldata sent" : "Calldata built (dry run, not sent)"}</p>
                    <Calldata data={p.call.data} />
                  </div>
                ) : (
                  <p className="text-xs faint">{p.status === "waiting" ? "Built and sent only after your OK." : "Nothing was built or signed for this one."}</p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="card p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Receipt chain</p>
            <p className="text-sm muted">{desk.receipts.length} receipts · each hash covers the one before it</p>
          </div>
          <button className="btn btn-ghost" onClick={() => setShowChain((s) => !s)} aria-expanded={showChain}>{showChain ? "Hide" : "Show"}</button>
        </div>
        {showChain && (
          <ol className="mt-4 space-y-2">
            {desk.receipts.map((r) => (
              <li key={r.id} className="rounded-xl border hairline p-3">
                <div className="flex justify-between gap-2 text-[11px] font-mono faint"><span>#{r.seq} · {r.kind}</span><span>{new Date(r.at).toLocaleTimeString()}</span></div>
                <p className="text-sm mt-1">{r.summary}</p>
                <p className="font-mono text-[10px] faint mt-1 break-hex">{r.hash}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function fmtLocal(units: string) {
  return Number(BigInt(units) / 10n ** 14n) / 10_000;
}

function FxBlock({ p }: { p: Payout }) {
  const fx = p.fx!;
  const live = fx.kind === "firm";
  return (
    <div className="rounded-xl border border-yellow/30 p-3 text-sm space-y-1">
      <p className="eyebrow">{live ? "Textile FX · firm quote" : "Textile FX · live preview price, nothing sent"}</p>
      {fx.error ? (
        <p className="text-orange text-xs">{fx.error}</p>
      ) : (
        <>
          <p>
            <span className="font-mono">{p.amount} USD₮</span> → <span className="font-mono text-yellow">{fmtLocal(fx.buyAmount).toLocaleString("en-US")} {p.currency}</span>
          </p>
          <p className="text-xs muted">Rate {fx.rate} {p.currency} per USD₮ · Textile fee {Number(fx.feeAmount) / 1e6} USD₮ · priced {new Date(fx.at).toLocaleTimeString()}</p>
        </>
      )}
    </div>
  );
}

function SessionPanel({ desk, busy, onRevoke, onTry }: { desk: DeskPublic; busy: string | null; onRevoke: () => void; onTry: () => void }) {
  const m = desk.mandate;
  const st = mandateState(m, new Date());
  const rt = desk.mode;
  const [confirm, setConfirm] = useState(false);
  const attempts = desk.payouts.filter((p) => p.invoiceId.startsWith("TEST-"));
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b hairline py-2 text-sm"><dt className="faint shrink-0">{k}</dt><dd className="text-right break-hex">{v}</dd></div>
  );
  return (
    <section className="space-y-4">
      <div className="card p-5 sm:p-6">
        <p className="eyebrow">Altana session key · Kestrel payout agent</p>
        <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Session state">
          {[["Granted", true], [st === "expired" ? "Expired" : "Revoked", st !== "active"]].map(([l, on], i) => (
            <div key={i} className={`rounded-xl border p-3 text-center text-sm font-semibold ${on ? (i === 0 ? "border-green/50 text-green" : "border-orange/60 bg-orange/10 text-orange") : "hairline faint"}`}>
              {l as string}
              <p className="text-[11px] font-normal muted mt-0.5">{i === 0 ? new Date(desk.createdAt).toUTCString().slice(5, 22) + " UTC" : st === "revoked" ? new Date(m.revokedAt!).toUTCString().slice(5, 22) + " UTC" : st === "expired" ? "expiry reached" : "not yet"}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm">{st === "active" ? "The agent can pay inside its limits right now." : st === "revoked" ? "The session is revoked. Every payout attempt is refused." : "The session expired. Every payout attempt is refused."}</p>
        <dl className="mt-4">
          {row("Altana wallet", rt.sessionWallet ? <a className="font-mono text-yellow" href={addressUrl(rt.sessionWallet)} target="_blank" rel="noreferrer">{rt.sessionWallet}</a> : <span className="muted">not created yet (needs the owner key)</span>)}
          {row("Contract allowlist", <span className="font-mono">USD₮ transfer{m.payees.some((p) => p.currency && p.currency !== "USDT") ? " + Textile swap, local-token transfer" : ""}</span>)}
          {row("Spend cap", <span className="font-mono">{m.weeklyCap} USD₮ per week</span>)}
          {row("Expiry", new Date(m.expiresAt).toUTCString().slice(5, 22) + " UTC")}
          {row("Onchain revoke tx", rt.revokeTxHash ? <a className="font-mono text-yellow" href={txUrl(rt.revokeTxHash)} target="_blank" rel="noreferrer">{rt.revokeTxHash}</a> : <span className="muted">{st === "revoked" ? "none yet: this desk is a dry run, so no transaction was sent" : "none yet"}</span>)}
        </dl>
        <p className="mt-3 text-xs faint">Dry run: the desk enforces the same limits and the revoke below is real in the desk, but no Celo transaction exists until the owner grants and revokes with their key (<span className="font-mono">npm run altana:grant</span>, <span className="font-mono">npm run altana:revoke</span>).</p>
      </div>

      <div className="card p-5 sm:p-6">
        <p className="font-semibold">See it for yourself</p>
        <p className="text-sm muted mt-1">The agent tries to pay 1 USD₮ to {m.payees[0]?.name ?? "a payee"}. Before revoke it is approved. After revoke it is refused.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-yellow" disabled={!!busy} onClick={onTry}>{busy === "try" ? "Trying…" : "Let the agent try a payout"}</button>
          {st === "active" && !confirm && <button className="btn btn-ghost !border-orange/60 text-orange" onClick={() => setConfirm(true)}>Revoke session…</button>}
          {st === "active" && confirm && (
            <>
              <button className="btn bg-orange text-white" disabled={!!busy} onClick={() => { setConfirm(false); onRevoke(); }}>Yes, revoke now</button>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Keep it</button>
            </>
          )}
        </div>
        {attempts.length > 0 && (
          <ul className="mt-4 space-y-2">
            {attempts.map((p) => (
              <li key={p.id} className="rounded-xl border hairline p-3 flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-mono text-xs faint">{p.invoiceId}</p><p className="text-sm muted">{p.reasons[0]}</p></div>
                <Verdict v={p.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function MandateEditor({ desk, busy, onSave, onRevoke, onFresh }: { desk: DeskPublic; busy: string | null; onSave: (m: Partial<Mandate>) => void; onRevoke: () => void; onFresh: () => void }) {
  const m = desk.mandate;
  const [f, setF] = useState(() => ({ owner: m.owner, agentName: m.agentName, weeklyCap: m.weeklyCap, reviewLimit: m.reviewLimit, feeHeadroom: m.feeHeadroom, expires: m.expiresAt.slice(0, 10), payees: m.payees.map((p) => ({ ...p })) as Payee[] }));
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setF({ owner: m.owner, agentName: m.agentName, weeklyCap: m.weeklyCap, reviewLimit: m.reviewLimit, feeHeadroom: m.feeHeadroom, expires: m.expiresAt.slice(0, 10), payees: m.payees.map((p) => ({ ...p })) });
  }, [m]);
  const revoked = !!m.revokedAt;
  const setP = (n: number, patch: Partial<Payee>) => setF({ ...f, payees: f.payees.map((p, i) => (i === n ? { ...p, ...patch } : p)) });

  return (
    <section className="space-y-4">
      <form
        className="card p-5 sm:p-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ owner: f.owner, agentName: f.agentName, weeklyCap: f.weeklyCap, reviewLimit: f.reviewLimit, feeHeadroom: f.feeHeadroom, expiresAt: new Date(f.expires + "T23:59:00Z").toISOString(), payees: f.payees });
        }}
      >
        <fieldset disabled={revoked} className="space-y-4 disabled:opacity-60">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm muted">Works for<input className="field mt-1" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></label>
            <label className="text-sm muted">Agent name<input className="field mt-1" value={f.agentName} onChange={(e) => setF({ ...f, agentName: e.target.value })} /></label>
            <label className="text-sm muted">Weekly cap (USD₮)<input inputMode="decimal" className="field mt-1 font-mono" value={f.weeklyCap} onChange={(e) => setF({ ...f, weeklyCap: e.target.value })} /></label>
            <label className="text-sm muted">Needs your OK above (USD₮)<input inputMode="decimal" className="field mt-1 font-mono" value={f.reviewLimit} onChange={(e) => setF({ ...f, reviewLimit: e.target.value })} /></label>
            <label className="text-sm muted">Kept for relay fees (USD₮)<input inputMode="decimal" className="field mt-1 font-mono" value={f.feeHeadroom} onChange={(e) => setF({ ...f, feeHeadroom: e.target.value })} /></label>
            <label className="text-sm muted">Expires (UTC)<input type="date" className="field mt-1" value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></label>
          </div>
          <div>
            <p className="eyebrow mb-2">Payees the agent may pay</p>
            <ul className="space-y-2">
              {f.payees.map((p, n) => (
                <li key={n} className="rounded-xl border hairline p-3 grid grid-cols-[1fr_auto] gap-2">
                  <input aria-label="Payee name" className="field" value={p.name} onChange={(e) => setP(n, { name: e.target.value })} placeholder="Name" />
                  <button type="button" className="btn btn-ghost !px-3" aria-label={`Remove ${p.name || "payee"}`} onClick={() => setF({ ...f, payees: f.payees.filter((_, i) => i !== n) })}>✕</button>
                  <input aria-label="Payee address" className="field font-mono text-sm col-span-2" value={p.address} onChange={(e) => setP(n, { address: e.target.value.trim() as Payee["address"] })} placeholder="0x…" />
                  <select aria-label="Paid in" className="field col-span-2" value={p.currency ?? "USDT"} onChange={(e) => setP(n, { currency: e.target.value as PayCurrency })}>
                    {(Object.keys(CURRENCY_LABEL) as PayCurrency[]).map((c) => <option key={c} value={c}>Paid in {CURRENCY_LABEL[c]}{c !== "USDT" ? " (via Textile FX)" : ""}</option>)}
                  </select>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-ghost mt-2" onClick={() => setF({ ...f, payees: [...f.payees, { name: "", address: "" as Payee["address"] }] })}>+ Add payee</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-yellow" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save mandate"}</button>
          </div>
          <p className="text-xs faint">Live mode: the weekly cap, USD₮-only allowlist and expiry are also granted onchain to the agent&apos;s Altana session (scripts/grant-session.ts). The desk never pays more than the session allows.</p>
        </fieldset>
      </form>

      <div className="card p-5 sm:p-6 border-orange/30">
        <p className="font-semibold">{revoked ? "Mandate revoked" : "Revoke the mandate"}</p>
        <p className="text-sm muted mt-1">{revoked ? `Revoked ${new Date(m.revokedAt!).toUTCString().slice(5, 22)} UTC. Waiting payouts were cancelled.` : "Stops every payout at once and cancels anything waiting. In live mode this is one revokeSession transaction on Celo."}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {!revoked && !confirm && <button className="btn btn-ghost !border-orange/60 text-orange" onClick={() => setConfirm(true)}>Revoke…</button>}
          {!revoked && confirm && (
            <>
              <button className="btn bg-orange text-white" disabled={!!busy} onClick={() => { setConfirm(false); onRevoke(); }}>Yes, revoke now</button>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Keep it</button>
            </>
          )}
          <button className="btn btn-ghost" disabled={!!busy} onClick={onFresh}>Start a fresh desk</button>
        </div>
      </div>
    </section>
  );
}

function Connect({ desk, keys, say }: { desk: DeskPublic; keys: Keys; say: (k: "ok" | "err", t: string) => void }) {
  const [show, setShow] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      say("ok", `${what} copied.`);
    } catch {
      say("err", "Copy is blocked here. Press and hold to select instead.");
    }
  };
  const p = desk.mandate.payees[2] ?? desk.mandate.payees[0];
  const curl = `curl -X POST ${origin}/api/v1/proposals \\
  -H "Authorization: Bearer ${show ? keys.agentKey : "rd_agent_…"}" \\
  -H "Content-Type: application/json" \\
  -d '{"invoiceId":"KS-1045","payeeName":"${p?.name ?? ""}","to":"${p?.address ?? "0x…"}","amount":"60","memo":"Extra copy edits"}'`;
  const s = desk.mode;
  return (
    <section className="space-y-4">
      <div className="card p-5 sm:p-6">
        <p className="font-semibold">Agent key</p>
        <p className="text-sm muted mt-1">Can propose payouts and read their status. Cannot change the mandate or approve itself.</p>
        <p className="mt-3 font-mono text-xs break-hex rounded-xl bg-[#f3ede2] border hairline p-3">{show ? keys.agentKey : "rd_agent_" + "•".repeat(24)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={() => setShow((x) => !x)}>{show ? "Hide" : "Reveal"}</button>
          <button className="btn btn-ghost" onClick={() => copy(keys.agentKey, "Agent key")}>Copy key</button>
        </div>
      </div>
      <div className="card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">Propose from your own agent</p>
          <button className="btn btn-ghost" onClick={() => copy(curl.replace("rd_agent_…", keys.agentKey), "curl command")}>Copy</button>
        </div>
        <pre className="mt-3 font-mono text-[11px] leading-relaxed overflow-x-auto rounded-xl bg-[#f3ede2] border hairline p-3"><code>{curl}</code></pre>
      </div>
      <div className="card p-5 sm:p-6">
        <p className="font-semibold">Onchain status</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="faint">Mode</dt><dd>{s.mode === "live" ? "Live on Celo mainnet" : "Dry run (nothing is sent)"}</dd>
          <dt className="faint">Chain</dt><dd className="font-mono">Celo · {s.chainId}</dd>
          <dt className="faint">Storage</dt><dd>{s.storage === "redis" ? "Redis (shared)" : s.storage === "file" ? "Local files" : "Per-instance /tmp + sealed copy in this browser (demo)"}</dd>
          <dt className="faint">Textile FX</dt><dd>{s.textileKey ? "Firm quotes enabled" : "Live preview prices only (no API key)"}</dd>
          <dt className="faint">Tag codes</dt><dd className="font-mono text-yellow break-hex">{s.attributionCodes.join(",")}{!s.celoCodeSet && <span className="text-orange"> + celo code pending</span>}</dd>
          <dt className="faint">Altana wallet</dt><dd className="font-mono break-hex">{s.sessionWallet ? <a className="text-yellow" href={addressUrl(s.sessionWallet)} target="_blank" rel="noreferrer">{s.sessionWallet}</a> : <span className="muted">not granted yet</span>}</dd>
          <dt className="faint">Session expiry</dt><dd>{s.sessionExpiry ? new Date(s.sessionExpiry * 1000).toUTCString() : <span className="muted">—</span>}</dd>
          <dt className="faint">ERC-8004 agent</dt><dd>{s.erc8004AgentId ? <a className="text-yellow" href={`https://8004scan.io/agents/celo/${s.erc8004AgentId}`} target="_blank" rel="noreferrer">#{s.erc8004AgentId}</a> : <span className="muted">not registered yet</span>}</dd>
        </dl>
        {s.notes.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs muted list-disc pl-4">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        )}
      </div>
    </section>
  );
}
