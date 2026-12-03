import { runtimeStatus } from "@/lib/server/runtime";
import { handle, json } from "@/lib/server/http";

export const GET = handle(async () => json(runtimeStatus()));
