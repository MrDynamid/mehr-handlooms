import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Marks a review helpful, or removes the vote if it already exists. */
export const toggleReviewHelpful = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ review_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase
      .from("review_votes")
      .select("id")
      .eq("review_id", data.review_id)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (existing) {
      const { error } = await context.supabase.from("review_votes").delete().eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { voted: false as const };
    }

    const { error } = await context.supabase
      .from("review_votes")
      .insert({ review_id: data.review_id, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { voted: true as const };
  });

/** Review ids the signed-in shopper has already marked helpful. */
export const getMyReviewVotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("review_votes")
      .select("review_id")
      .eq("user_id", context.userId);
    return { reviewIds: (data ?? []).map((row) => row.review_id) };
  });
