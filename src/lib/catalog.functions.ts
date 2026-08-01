import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getStorefront = createServerFn({ method: "GET" }).handler(async () => {
  const { createPublicClient } = await import("./supabase-public.server");
  const supabase = createPublicClient();

  const [products, categories, banners] = await Promise.all([
    supabase.from("products").select("*").order("created_at", { ascending: true }),
    supabase.from("categories").select("*").order("position", { ascending: true }),
    supabase.from("banners").select("*").eq("active", true).order("position", { ascending: true }),
  ]);

  if (products.error) throw new Error(products.error.message);
  if (categories.error) throw new Error(categories.error.message);
  if (banners.error) throw new Error(banners.error.message);

  return {
    products: products.data ?? [],
    categories: categories.data ?? [],
    banners: banners.data ?? [],
  };
});

export const getProductDetail = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./supabase-public.server");
    const supabase = createPublicClient();

    const { data: product, error } = await supabase
      .from("products")
      .select("*")
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!product) return null;

    const [reviews, related] = await Promise.all([
      supabase
        .from("reviews")
        .select("*")
        .eq("product_slug", data.slug)
        .eq("approved", true)
        .order("helpful_count", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("products")
        .select("*")
        .eq("category_slug", product.category_slug)
        .neq("slug", data.slug)
        .limit(4),
    ]);

    // Review photos live in a private bucket — hand out short-lived signed links.
    const rows = reviews.data ?? [];
    const paths = rows.map((row) => row.image_url).filter((path): path is string => Boolean(path));
    let signed: Record<string, string> = {};
    if (paths.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: urls } = await supabaseAdmin.storage
        .from("review-photos")
        .createSignedUrls(paths, 60 * 60);
      for (const entry of urls ?? []) {
        if (entry.path && entry.signedUrl) signed[entry.path] = entry.signedUrl;
      }
    }

    return {
      product,
      reviews: rows.map((row) => ({
        ...row,
        image_url: row.image_url ? (signed[row.image_url] ?? null) : null,
      })),
      related: related.data ?? [],
    };
  });

export const validateCoupon = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ code: z.string().min(2).max(40), subtotal: z.number().int().min(0) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./supabase-public.server");
    const supabase = createPublicClient();

    const { data: coupon } = await supabase
      .from("coupons")
      .select("*")
      .eq("code", data.code.trim().toUpperCase())
      .eq("active", true)
      .maybeSingle();

    if (!coupon) return { ok: false as const, message: "That code isn't valid." };
    if (data.subtotal < coupon.min_order) {
      return {
        ok: false as const,
        message: `Add ₹${(coupon.min_order - data.subtotal).toLocaleString("en-IN")} more to use ${coupon.code}.`,
      };
    }

    const discount =
      coupon.type === "percentage"
        ? Math.round((data.subtotal * coupon.value) / 100)
        : Math.min(coupon.value, data.subtotal);

    return { ok: true as const, code: coupon.code, label: coupon.label, discount };
  });

export const subscribeNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().email().max(255) }).parse(input))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const request = getRequest();
    const clientKey =
      request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";

    const windowMs = 60 * 60 * 1000;
    const now = Date.now();
    const { data: row } = await supabaseAdmin
      .from("newsletter_throttle")
      .select("hits, window_start")
      .eq("client_key", clientKey)
      .maybeSingle();

    const fresh = !row || now - new Date(row.window_start).getTime() > windowMs;
    const hits = fresh ? 1 : row.hits + 1;
    if (hits > 5) {
      return { ok: false as const, message: "Too many sign-ups. Please try again later." };
    }

    await supabaseAdmin.from("newsletter_throttle").upsert({
      client_key: clientKey,
      hits,
      window_start: fresh ? new Date(now).toISOString() : row.window_start,
    });

    const { error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .insert({ email: data.email.toLowerCase() });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    return { ok: true as const };
  });