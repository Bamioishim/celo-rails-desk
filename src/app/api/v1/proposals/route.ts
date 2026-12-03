import { propose } from "@/lib/server/desk";
import { auth, body, handle, json } from "@/lib/server/http";
import type { ProposalInput } from "@/lib/policy";

/** An outside agent proposes one payout with its agent key. */
export const POST = handle(async (req) => {
  const { desk } = await auth(req, "any");
  const p = await propose(desk.id, await body<ProposalInput>(req), "agent_api");
  return json(p, 201);
});
