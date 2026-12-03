import "server-only";
import { NextResponse } from "next/server";
import { findDeskByKey, HttpError, loadDesk, restoreFromSnapshot, sealDesk, storageKind, type Desk } from "./store";

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function auth(req: Request, need: "owner" | "agent" | "any"): Promise<{ desk: Desk; role: "owner" | "agent" }> {
  const h = req.headers.get("authorization") ?? "";
  const key = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!key) throw new HttpError(401, "Send your key as: Authorization: Bearer rd_…");
  let found = await findDeskByKey(key);
  const snap = req.headers.get("x-desk-snapshot");
  if (snap) {
    // Another instance may have newer state than this one: the sealed copy wins if it is newer.
    const restored = await restoreFromSnapshot(snap, key);
    if (restored && (!found || restored.desk.rev > found.desk.rev)) found = restored;
  }
  if (!found) throw new HttpError(401, "That key does not open any desk.");
  if (need === "owner" && found.role !== "owner") throw new HttpError(403, "Only the owner key can do this. The agent key can propose payouts but never change rules or approve itself.");
  return found;
}

/** JSON response that also carries a fresh sealed copy of the desk when storage is per-instance. */
export async function deskJson(deskId: string, payload: Record<string, unknown>, status = 200) {
  if (storageKind() === "redis") return json(payload, status);
  const d = await loadDesk(deskId);
  const snapshot = d ? sealDesk(d) : null;
  return json(snapshot ? { ...payload, snapshot } : payload, status);
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Body must be JSON.");
  }
}

export function handle(fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong on the desk." }, 500);
    }
  };
}
