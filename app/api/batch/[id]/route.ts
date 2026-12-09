import { z } from "zod";
import { handler } from "@/lib/api";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

// "Deshacer" lo que se acaba de guardar
export const DELETE = handler<Ctx>(async (_req, ctx) => {
  const id = z.uuid().parse((await ctx.params).id);
  await db().query("DELETE FROM transactions WHERE batch_id=$1", [id]);
});
