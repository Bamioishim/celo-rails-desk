import { toPublic } from "@/lib/server/desk";
import { auth, deskJson, handle } from "@/lib/server/http";

export const GET = handle(async (req) => {
  const { desk, role } = await auth(req, "any");
  return deskJson(desk.id, { role, desk: toPublic(desk) });
});
