import Link from "next/link";
import type { Hex } from "viem";
import { explainCalldata } from "@/lib/celo";

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 min-h-[44px]" aria-label="Rails Desk home">
      <svg width={small ? 24 : 28} height={small ? 24 : 28} viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="20" fill="none" stroke="#FCFF52" strokeWidth="7" />
        <rect x="28.5" y="6" width="7" height="52" fill="#050505" />
        <rect x="30.5" y="16" width="3" height="32" fill="#FCF6F1" />
      </svg>
      <span className="font-serif text-[1.35rem] leading-none tracking-tight">Rails Desk</span>
    </Link>
  );
}

const VERDICT_LABEL: Record<string, string> = {
  approved: "Approved",
  needs_ok: "Needs your OK",
  blocked: "Blocked",
  paid: "Paid on Celo",
  simulated: "Approved · dry run",
  waiting: "Needs your OK",
  refused: "Refused",
  failed: "Failed",
};

export function Verdict({ v }: { v: string }) {
  const cls =
    v === "approved" || v === "paid" || v === "simulated"
      ? "v-approved"
      : v === "needs_ok" || v === "waiting"
        ? "v-needs_ok"
        : v === "blocked" || v === "failed"
          ? "v-blocked"
          : "v-neutral";
  return (
    <span className={`pill ${cls}`}>
      <span className="inline-block w-1.5 h-1.5 rounded-full bg-current" aria-hidden />
      {VERDICT_LABEL[v] ?? v}
    </span>
  );
}

const PART_COLOR: Record<string, string> = {
  selector: "text-lilac",
  to: "text-ink",
  amount: "text-green",
  codes: "text-yellow",
  length: "text-orange",
  schema: "text-orange",
  marker: "text-[#7cc0ff]",
};

export function Calldata({ data, compact = false }: { data: Hex | string; compact?: boolean }) {
  const parts = explainCalldata(data as Hex);
  return (
    <div className="space-y-2">
      <p className="font-mono text-[11px] leading-relaxed break-hex bg-black/60 rounded-xl p-3 border hairline">
        <span className="faint">0x</span>
        {parts.map((p) => (
          <span key={p.label} className={PART_COLOR[p.label]}>
            {p.hex}
          </span>
        ))}
      </p>
      {!compact && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {parts.map((p) => (
            <div key={p.label} className="contents">
              <dt className={`font-mono ${PART_COLOR[p.label]}`}>{p.label}</dt>
              <dd className="muted break-hex">{p.note}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
