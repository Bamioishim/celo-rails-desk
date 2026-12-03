import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

beforeAll(() => {
  process.env.RAILS_DESK_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rd-"));
  delete process.env.RAILS_DESK_LIVE;
});

describe("desk", () => {
  it("runs the sample week end to end in dry run", async () => {
    const desk = await import("@/lib/server/desk");
    const store = await import("@/lib/server/store");
    const { desk: d0, ownerKey, agentKey } = await desk.createDesk();
    expect((await store.findDeskByKey(ownerKey))?.role).toBe("owner");
    expect((await store.findDeskByKey(agentKey))?.role).toBe("agent");

    const run = await desk.runAgent(d0.id);
    expect(run.results.map((r) => r.status)).toEqual(["simulated", "waiting", "blocked", "simulated"]);
    expect(run.desk.spentThisWeek).toBe("450"); // 120 + 90 paid, 240 reserved
    expect(run.desk.mode.mode).toBe("dry_run");
    expect(run.results[0].call?.data.endsWith("80218021802180218021802180218021")).toBe(true);

    // duplicate of a paid invoice is blocked
    const dup = await desk.propose(d0.id, { invoiceId: "KS-1041", payeeName: "Ana Ruiz", to: run.results[0].to, amount: "10" }, "agent_api");
    expect(dup.status).toBe("blocked");

    const waiting = run.results[1];
    const after = await desk.decideWaiting(d0.id, waiting.id, "approve");
    expect(after.payouts.find((p) => p.id === waiting.id)?.status).toBe("simulated");
    await expect(desk.decideWaiting(d0.id, waiting.id, "approve")).rejects.toThrow(/already/);

    const rev = await desk.revoke(d0.id);
    expect(rev.mandate.revokedAt).toBeTruthy();
    const late = await desk.propose(d0.id, { invoiceId: "KS-9", payeeName: "Priya Shah", to: run.results[3].to, amount: "1" }, "agent_api");
    expect(late.status).toBe("blocked");
    expect(rev.chainOk).toBe(true);
  });

  it("serialises concurrent proposals so the cap holds", async () => {
    const desk = await import("@/lib/server/desk");
    const { desk: d0 } = await desk.createDesk();
    const ana = d0.mandate.payees[0];
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => desk.propose(d0.id, { invoiceId: `C-${i}`, payeeName: ana.name, to: ana.address, amount: "100" }, "agent_api")),
    );
    const paid = results.filter((r) => r.status === "simulated").length;
    expect(paid).toBe(4); // 4 × 100 = 400 ≤ 495; the 5th would pass the cap
    const { loadDesk } = await import("@/lib/server/store");
    const full = await loadDesk(d0.id);
    expect(desk.verifyChain(full!.receipts)).toBe(true);
  });

  it("detects a tampered receipt", async () => {
    const desk = await import("@/lib/server/desk");
    const { loadDesk } = await import("@/lib/server/store");
    const { desk: d0 } = await desk.createDesk();
    const full = (await loadDesk(d0.id))!;
    full.receipts[0].summary = "edited";
    expect(desk.verifyChain(full.receipts)).toBe(false);
  });
});

describe("sealed snapshot fallback", () => {
  it("restores a desk on an instance that never saw it, only for a matching key", async () => {
    const desk = await import("@/lib/server/desk");
    const store = await import("@/lib/server/store");
    const { desk: d0, ownerKey, agentKey } = await desk.createDesk();
    const full = (await store.loadDesk(d0.id))!;
    const snap = store.sealDesk(full)!;
    expect(snap.startsWith("v1.")).toBe(true);
    // simulate a cold instance: the file is gone
    const fs = await import("node:fs/promises");
    await fs.rm(`${process.env.RAILS_DESK_DATA_DIR}/${d0.id}.json`);
    expect(await store.findDeskByKey(ownerKey)).toBeNull();
    expect(await store.restoreFromSnapshot(snap, "rd_owner_wrong")).toBeNull();
    expect((await store.restoreFromSnapshot(snap, agentKey))?.role).toBe("agent");
    expect((await store.findDeskByKey(ownerKey))?.desk.id).toBe(d0.id);
    // tampering breaks the seal
    expect(store.unsealDesk(snap.slice(0, -4) + "AAAA")).toBeNull();
  });
});

describe("Textile FX payout (dry run)", () => {
  it("approving Tomás builds approve → Textile swap → wBRL transfer with a live preview", async () => {
    const desk = await import("@/lib/server/desk");
    const { desk: d0 } = await desk.createDesk();
    const run = await desk.runAgent(d0.id);
    const t = run.results[1];
    const after = await desk.decideWaiting(d0.id, t.id, "approve");
    const p = after.payouts.find((x) => x.id === t.id)!;
    expect(p.status).toBe("simulated");
    expect(p.currency).toBe("wBRL");
    expect(p.steps?.map((s) => s.to)).toEqual([
      "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
      "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3",
      "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
    ]);
    // Network may be unavailable in CI: then the preview carries an error instead of a price.
    expect(p.fx && (BigInt(p.fx.buyAmount) > 0n || !!p.fx.error)).toBe(true);
  }, 30_000);
});
