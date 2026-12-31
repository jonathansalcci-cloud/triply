import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { TripContext } from "@triply/core";
import { SupabaseTripRepository } from "@triply/db";
import { requireSession } from "./session";

/** Contexto dos casos de uso: o usuário logado e o repositório com o JWT dele. */
export async function tripContext(next?: string): Promise<TripContext> {
  const { supabase, user } = await requireSession(next);
  return {
    userId: user.id,
    trips: new SupabaseTripRepository(supabase),
    now: () => new Date(),
    randomToken: () => randomBytes(24).toString("base64url"),
    hashToken: async (token) => createHash("sha256").update(token, "utf8").digest("hex"),
  };
}
