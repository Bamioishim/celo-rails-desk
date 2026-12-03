import { decideWaiting } from "@/lib/server/desk";
import { auth, body, deskJson, handle } from "@/lib/server/http";
import { HttpError } from "@/lib/server/store";

export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { desk } = await auth(req, "owner");
  const { decision } = await body<{ decision: string }>(req);
  if (decision !== "approve" && decision !== "refuse") throw new HttpError(400, 'decision must be "approve" or "refuse".');
  return deskJson(desk.id, { desk: await decideWaiting(desk.id, id, decision) });
});
