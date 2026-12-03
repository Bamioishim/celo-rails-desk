import { revoke } from "@/lib/server/desk";
import { auth, handle, json } from "@/lib/server/http";

export const POST = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return json({ desk: await revoke(desk.id) });
});
