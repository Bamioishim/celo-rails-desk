import type { Mandate, Verdict } from "./policy";
import type { FxQuote, PayCurrency } from "./textile";

export type Invoice = {
  invoiceId: string;
  payeeName: string;
  to: string;
  amount: string;
  memo: string;
  source: "inbox" | "agent_api";
  status: "open" | "handled";
  addedAt: string;
};

export type PayoutStatus = "paid" | "simulated" | "waiting" | "refused" | "blocked" | "failed";

export type Payout = {
  id: string;
  invoiceId: string;
  payeeName: string;
  to: string;
  amount: string;
  units: string | null;
  memo: string;
  verdict: Verdict;
  status: PayoutStatus;
  reasons: string[];
  createdAt: string;
  decidedAt: string | null;
  call: { to: string; data: string } | null;
  tx: { mode: "dry_run" | "live"; hash?: string; error?: string; tagCodes?: string[] } | null;
  /** Set when the payee is paid in a local stablecoin bought on Textile FX. */
  currency?: PayCurrency;
  fx?: (FxQuote & { error?: string }) | null;
  /** Every call in the Altana batch, in order. */
  steps?: { to: string; label: string; data?: string }[];
  receiptId: string;
};

export type Receipt = {
  id: string;
  seq: number;
  at: string;
  kind: "desk_created" | "mandate_set" | "proposal" | "decision" | "payout" | "revoke";
  summary: string;
  ref: string | null;
  prevHash: string;
  hash: string;
};

export type DeskPublic = {
  id: string;
  createdAt: string;
  mandate: Mandate;
  invoices: Invoice[];
  payouts: Payout[];
  receipts: Receipt[];
  chainOk: boolean;
  spentThisWeek: string;
  mode: RuntimeStatus;
};

export type RuntimeStatus = {
  mode: "dry_run" | "live";
  chainId: number;
  attributionCodes: string[];
  celoCodeSet: boolean;
  sessionWallet: string | null;
  sessionExpiry: number | null;
  erc8004AgentId: string | null;
  revokeTxHash: string | null;
  storage: "redis" | "file" | "instance_tmp";
  textileKey: boolean;
  notes: string[];
};
