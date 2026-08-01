import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

const emailInput = (input: unknown) =>
  z.object({ email: z.string().email().max(255) }).parse(input);

async function context() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const request = getRequest();
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  return { supabaseAdmin, ip };
}

function keysFor(email: string, ip: string) {
  return [`email:${email.trim().toLowerCase()}`, `ip:${ip}`];
}

/** Returns whether a sign-in attempt is allowed, and the cooldown left in seconds. */
export const checkSignInAllowed = createServerFn({ method: "POST" })
  .inputValidator(emailInput)
  .handler(async ({ data }) => {
    const { supabaseAdmin, ip } = await context();
    const since = new Date(Date.now() - WINDOW_MS).toISOString();

    const { data: rows } = await supabaseAdmin
      .from("auth_attempts")
      .select("attempt_key, created_at")
      .in("attempt_key", keysFor(data.email, ip))
      .gte("created_at", since)
      .order("created_at", { ascending: false });

    const attempts = rows ?? [];
    const grouped = new Map<string, string[]>();
    for (const row of attempts) {
      grouped.set(row.attempt_key, [...(grouped.get(row.attempt_key) ?? []), row.created_at]);
    }

    for (const stamps of grouped.values()) {
      if (stamps.length >= MAX_FAILURES) {
        const oldestInWindow = new Date(stamps[stamps.length - 1]!).getTime();
        const retryAfter = Math.max(
          1,
          Math.ceil((oldestInWindow + WINDOW_MS - Date.now()) / 1000),
        );
        return { allowed: false as const, retryAfter };
      }
    }

    return { allowed: true as const, retryAfter: 0 };
  });

/** Logs one failed sign-in for the email and the network address. */
export const recordSignInFailure = createServerFn({ method: "POST" })
  .inputValidator(emailInput)
  .handler(async ({ data }) => {
    const { supabaseAdmin, ip } = await context();
    await supabaseAdmin
      .from("auth_attempts")
      .insert(keysFor(data.email, ip).map((attempt_key) => ({ attempt_key, kind: "signin" })));

    // Opportunistic cleanup so the table stays small.
    await supabaseAdmin
      .from("auth_attempts")
      .delete()
      .lt("created_at", new Date(Date.now() - WINDOW_MS * 4).toISOString());

    return { ok: true as const };
  });

/** Clears the cooldown after a successful sign-in. */
export const clearSignInFailures = createServerFn({ method: "POST" })
  .inputValidator(emailInput)
  .handler(async ({ data }) => {
    const { supabaseAdmin, ip } = await context();
    await supabaseAdmin.from("auth_attempts").delete().in("attempt_key", keysFor(data.email, ip));
    return { ok: true as const };
  });
