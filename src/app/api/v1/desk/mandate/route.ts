import { setMandate } from "@/lib/server/desk";
import { auth, body, handle, json } from "@/lib/server/http";
import type { Mandate } from "@/lib/policy";

export const PUT = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return json({ desk: await setMandate(desk.id, await body<Partial<Mandate>>(req)) });
});
