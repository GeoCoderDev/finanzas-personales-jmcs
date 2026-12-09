import { handler } from "@/lib/api";
import { loadState } from "@/lib/data";

export const dynamic = "force-dynamic";
export const GET = handler(() => loadState());
