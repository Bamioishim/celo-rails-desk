import { createDesk } from "@/lib/server/desk";
import { handle, json } from "@/lib/server/http";

export const POST = handle(async () => json(await createDesk(), 201));
