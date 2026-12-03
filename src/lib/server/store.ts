import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { Mandate } from "../policy";
import type { Invoice, Payout, Receipt } from "../types";

export type Desk = {
  id: string;
  createdAt: string;
  ownerKeyHash: string;
  agentKeyHash: string;
  mandate: Mandate;
  invoices: Invoice[];
  payouts: Payout[];
  receipts: Receipt[];
  rev: number;
};

const DIR = process.env.RAILS_DESK_DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "desks");

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newId = (p: string) => `${p}_${crypto.randomBytes(8).toString("hex")}`;
export const newKey = (p: string) => `${p}_${crypto.randomBytes(24).toString("base64url")}`;

function file(id: string) {
  if (!/^desk_[0-9a-f]{16}$/.test(id)) throw new Error("bad desk id");
  return path.join(DIR, `${id}.json`);
}

export async function loadDesk(id: string): Promise<Desk | null> {
  try {
    return JSON.parse(await fs.readFile(file(id), "utf8")) as Desk;
  } catch {
    return null;
  }
}

async function save(d: Desk) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = file(d.id) + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(d, null, 2));
  await fs.rename(tmp, file(d.id));
}

const locks = new Map<string, Promise<unknown>>();

/** Serialised read-modify-write per desk (one server process). */
export async function withDesk<T>(id: string, fn: (d: Desk) => Promise<T> | T): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const chained = prev.then(() => mine);
  locks.set(id, chained);
  await prev.catch(() => {});
  try {
    const d = await loadDesk(id);
    if (!d) throw new HttpError(404, "Desk not found.");
    const out = await fn(d);
    d.rev += 1;
    await save(d);
    return out;
  } finally {
    release();
    if (locks.get(id) === chained) locks.delete(id);
  }
}

export async function createDeskFile(d: Desk) {
  await save(d);
}

/** Lookup by key hash: scans the folder (fine for a local, single-team desk). */
export async function findDeskByKey(key: string): Promise<{ desk: Desk; role: "owner" | "agent" } | null> {
  const h = sha256(key);
  let names: string[] = [];
  try {
    names = await fs.readdir(DIR);
  } catch {
    return null;
  }
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    const d = await loadDesk(n.replace(/\.json$/, ""));
    if (!d) continue;
    if (d.ownerKeyHash === h) return { desk: d, role: "owner" };
    if (d.agentKeyHash === h) return { desk: d, role: "agent" };
  }
  return null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
