import { toPublic } from "@/lib/server/desk";
import { auth, handle, json } from "@/lib/server/http";

export const GET = handle(async (req) => {
  const { desk, role } = await auth(req, "any");
  return json({ role, desk: toPublic(desk) });
});
