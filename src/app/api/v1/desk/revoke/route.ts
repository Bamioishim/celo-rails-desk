import { revoke } from "@/lib/server/desk";
import { auth, deskJson, handle } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return deskJson(desk.id, { desk: await revoke(desk.id) });
});
