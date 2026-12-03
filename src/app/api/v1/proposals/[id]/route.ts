import { auth, deskJson, handle } from "@/lib/server/http";
import { HttpError } from "@/lib/server/store";

export const GET = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { desk } = await auth(req, "any");
  const p = desk.payouts.find((x) => x.id === id);
  if (!p) throw new HttpError(404, "Payout not found.");
  return deskJson(desk.id, { ...p });
});
