import { z } from "zod";
import { itemIconSchema } from "@habit-fire/core";
import { createCustomTrait, getTraitCatalog } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () =>
  getTraitCatalog(getDb(), (await requireUser()).id),
);
export const POST = route(async (req) =>
  createCustomTrait(
    getDb(),
    (await requireUser()).id,
    await parseBody(
      req,
      z.object({
        name: z.string().trim().min(1).max(40),
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
        icon: itemIconSchema.optional(),
      }),
    ),
  ),
);
