import { addInvoice } from "@/lib/server/desk";
import { auth, body, deskJson, handle } from "@/lib/server/http";

type In = { invoiceId: string; payeeName: string; to: string; amount: string; memo: string };

export const POST = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return deskJson(desk.id, { desk: await addInvoice(desk.id, await body<In>(req)) }, 201);
});
