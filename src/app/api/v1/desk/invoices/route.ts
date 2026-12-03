import { addInvoice } from "@/lib/server/desk";
import { auth, body, handle, json } from "@/lib/server/http";

type In = { invoiceId: string; payeeName: string; to: string; amount: string; memo: string };

export const POST = handle(async (req) => {
  const { desk } = await auth(req, "owner");
  return json({ desk: await addInvoice(desk.id, await body<In>(req)) }, 201);
});
