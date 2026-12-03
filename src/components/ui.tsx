import Link from "next/link";
import type { Hex } from "viem";
import { explainCalldata } from "@/lib/celo";

export function RailsMark({ size = 32 }: { size?: number }) {
  return (
    <span className="grid place-items-center bg-[#111] shrink-0" style={{ width: size, height: size, borderRadius: size * 0.28 }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 200 202" aria-hidden>
        <path fill="#fff" fillRule="evenodd" d="M0 0H135C171 0 194 22 194 58V112C194 128 188 142 176 150H198V202H111L65 167H0Z M71 45H115A30.5 30.5 0 0 1 115 106H71A30.5 30.5 0 0 1 71 45Z" />
        <rect y="172" width="63" height="3" fill="#fff" />
        <rect y="184" width="63" height="3" fill="#fff" />
        <rect y="197" width="63" height="3" fill="#fff" />
      </svg>
    </span>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 min-h-[44px]" aria-label="Rails Desk home">
      <RailsMark size={small ? 28 : 32} />
      <span className="font-serif text-[1.5rem] leading-none tracking-tight">Rails Desk</span>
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
  marker: "text-[#2f6fa8]",
};

export function Calldata({ data, compact = false }: { data: Hex | string; compact?: boolean }) {
  const parts = explainCalldata(data as Hex);
  return (
    <div className="space-y-2">
      <p className="font-mono text-[11px] leading-relaxed break-hex bg-[#f3ede2] rounded-xl p-3 border hairline">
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
