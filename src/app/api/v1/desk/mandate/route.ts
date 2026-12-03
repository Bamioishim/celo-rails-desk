import { setMandate } from "@/lib/server/desk";
import { auth, body, deskJson, handle } from "@/lib/server/http";
import type { Mandate } from "@/lib/policy";

export const PUT = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return deskJson(desk.id, { desk: await setMandate(desk.id, await body<Partial<Mandate>>(req)) });
});
