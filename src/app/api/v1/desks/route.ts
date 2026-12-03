import { createDesk } from "@/lib/server/desk";
import { deskJson, handle } from "@/lib/server/http";

export const POST = handle(async () => {
  const r = await createDesk();
  return deskJson(r.desk.id, r, 201);
});
