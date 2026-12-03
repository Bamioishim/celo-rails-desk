import { runAgent } from "@/lib/server/desk";
import { auth, handle, json } from "@/lib/server/http";

/** Runs the built-in payout agent over every open invoice. */
export const POST = handle(async (req) => {
  const { desk } = await auth(req, "any");
  return json(await runAgent(desk.id));
});
