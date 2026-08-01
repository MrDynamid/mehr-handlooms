import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type AdminContext = { supabase: any; userId: string };

async function assertAdmin(context: AdminContext) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin access required.");
  return context.supabase;
}

export const getAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [role, exists] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      supabaseAdmin.rpc("admin_exists"),
    ]);
    return { isAdmin: Boolean(role.data), adminExists: Boolean(exists.data) };
  });

/** One-time owner bootstrap — the database refuses this once any admin exists. */
export const claimFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const exists = await supabaseAdmin.rpc("admin_exists");
    if (exists.error) throw new Error(exists.error.message);
    if (exists.data) throw new Error("An owner already exists for this store.");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: context.userId, role: "admin" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabase = await assertAdmin(context);

    const [products, categories, banners, coupons, orders, reviews, subscribers] = await Promise.all([
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("position", { ascending: true }),
      supabase.from("banners").select("*").order("position", { ascending: true }),
      supabase.from("coupons").select("*").order("created_at", { ascending: false }),
      supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("reviews").select("*").order("created_at", { ascending: false }).limit(200),
      supabase
        .from("newsletter_subscribers")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    const orderRows = orders.data ?? [];
    const revenue = orderRows
      .filter((order: any) => order.status !== "cancelled")
      .reduce((sum: number, order: any) => sum + (order.total ?? 0), 0);

    return {
      products: products.data ?? [],
      categories: categories.data ?? [],
      banners: banners.data ?? [],
      coupons: coupons.data ?? [],
      orders: orderRows,
      reviews: reviews.data ?? [],
      subscribers: subscribers.data ?? [],
      stats: {
        revenue,
        orderCount: orderRows.length,
        pending: orderRows.filter((order: any) => order.status === "placed").length,
        products: (products.data ?? []).length,
        lowStock: (products.data ?? []).filter((product: any) => product.stock <= 5).length,
        subscribers: (subscribers.data ?? []).length,
      },
    };
  });

const productSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens only."),
  name: z.string().min(2).max(200),
  description: z.string().max(4000).default(""),
  details: z.string().max(2000).optional().default(""),
  fabric: z.string().max(200).optional().default(""),
  care: z.string().max(500).optional().default(""),
  price: z.number().int().min(0).max(10_000_000),
  compare_at_price: z.number().int().min(0).max(10_000_000).nullable().optional(),
  category_slug: z.string().min(1).max(120),
  images: z.array(z.string().max(500)).max(8).default([]),
  colors: z.array(z.string().max(60)).max(12).default([]),
  sizes: z.array(z.string().max(40)).max(12).default([]),
  badge: z.string().max(40).nullable().optional(),
  featured: z.boolean().default(false),
  stock: z.number().int().min(0).max(100000).default(0),
});

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => productSchema.parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const payload = {
      ...data,
      details: data.details || null,
      fabric: data.fabric || null,
      care: data.care || null,
      badge: data.badge || null,
      compare_at_price: data.compare_at_price || null,
    };
    const query = data.id
      ? supabase.from("products").update(payload).eq("id", data.id)
      : supabase.from("products").insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = await supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const categorySchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().min(2).max(120),
  tagline: z.string().max(200).optional().default(""),
  image: z.string().max(500).optional().default(""),
  position: z.number().int().min(0).max(999).default(0),
});

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => categorySchema.parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const payload = { ...data, tagline: data.tagline || null, image: data.image || null };
    const { error } = data.id
      ? await supabase.from("categories").update(payload).eq("id", data.id)
      : await supabase.from("categories").insert(payload);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = await supabase.from("categories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const bannerSchema = z.object({
  id: z.string().uuid().optional(),
  eyebrow: z.string().max(80).optional().default(""),
  title: z.string().min(2).max(200),
  subtitle: z.string().max(300).optional().default(""),
  cta_label: z.string().max(60).optional().default(""),
  cta_href: z.string().max(300).optional().default(""),
  image: z.string().max(500).optional().default(""),
  active: z.boolean().default(true),
  position: z.number().int().min(0).max(999).default(0),
});

export const saveBanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => bannerSchema.parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const payload = {
      ...data,
      eyebrow: data.eyebrow || null,
      subtitle: data.subtitle || null,
      cta_label: data.cta_label || null,
      cta_href: data.cta_href || null,
      image: data.image || null,
    };
    const { error } = data.id
      ? await supabase.from("banners").update(payload).eq("id", data.id)
      : await supabase.from("banners").insert(payload);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteBanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = await supabase.from("banners").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const couponSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .min(2)
    .max(40)
    .transform((value) => value.toUpperCase()),
  label: z.string().min(2).max(120),
  type: z.enum(["percentage", "fixed"]),
  value: z.number().int().min(0).max(1_000_000),
  min_order: z.number().int().min(0).max(10_000_000).default(0),
  active: z.boolean().default(true),
});

export const saveCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => couponSchema.parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = data.id
      ? await supabase.from("coupons").update(data).eq("id", data.id)
      : await supabase.from("coupons").insert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = await supabase.from("coupons").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum([
          "placed",
          "confirmed",
          "packed",
          "shipped",
          "out_for_delivery",
          "delivered",
          "cancelled",
        ]),
        payment_status: z.enum(["pending", "paid", "refunded", "failed"]).optional(),
        tracking_number: z.string().max(80).optional().default(""),
        courier: z.string().max(80).optional().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const existing = await supabase
      .from("orders")
      .select("status_history")
      .eq("id", data.id)
      .maybeSingle();
    const history = Array.isArray(existing.data?.status_history)
      ? (existing.data?.status_history as unknown[])
      : [];

    const { error } = await supabase
      .from("orders")
      .update({
        status: data.status,
        ...(data.payment_status ? { payment_status: data.payment_status } : {}),
        tracking_number: data.tracking_number || null,
        courier: data.courier || null,
        status_history: [...history, { status: data.status, at: new Date().toISOString() }],
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Rolls up the last 30 days for the admin overview charts. */
export const getAdminAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabase = await assertAdmin(context);
    const since = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000);
    since.setHours(0, 0, 0, 0);

    const { data: orders, error } = await supabase
      .from("orders")
      .select("total, status, payment_method, items, created_at, user_id, city")
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);

    const rows = (orders ?? []).filter((order: any) => order.status !== "cancelled");

    const byDay = new Map<string, { day: string; revenue: number; orders: number }>();
    for (let i = 0; i < 30; i += 1) {
      const date = new Date(since.getTime() + i * 24 * 60 * 60 * 1000);
      const key = date.toISOString().slice(0, 10);
      byDay.set(key, { day: key, revenue: 0, orders: 0 });
    }
    for (const order of rows) {
      const key = String(order.created_at).slice(0, 10);
      const bucket = byDay.get(key);
      if (!bucket) continue;
      bucket.revenue += order.total ?? 0;
      bucket.orders += 1;
    }

    const productTally = new Map<string, { name: string; units: number; revenue: number }>();
    for (const order of rows) {
      for (const item of (order.items ?? []) as any[]) {
        const entry = productTally.get(item.slug) ?? { name: item.name, units: 0, revenue: 0 };
        entry.units += item.quantity ?? 0;
        entry.revenue += (item.price ?? 0) * (item.quantity ?? 0);
        productTally.set(item.slug, entry);
      }
    }

    const tally = (key: "status" | "payment_method" | "city", source: any[]) => {
      const map = new Map<string, number>();
      for (const order of source) {
        const value = String(order[key] ?? "unknown");
        map.set(value, (map.get(value) ?? 0) + 1);
      }
      return [...map.entries()]
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
    };

    const revenue = rows.reduce((sum: number, order: any) => sum + (order.total ?? 0), 0);
    const customers = new Set(rows.map((order: any) => order.user_id));

    return {
      daily: [...byDay.values()],
      topProducts: [...productTally.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6),
      statusBreakdown: tally("status", orders ?? []),
      paymentMix: tally("payment_method", rows),
      topCities: tally("city", rows).slice(0, 6),
      totals: {
        revenue,
        orders: rows.length,
        customers: customers.size,
        aov: rows.length > 0 ? Math.round(revenue / rows.length) : 0,
      },
    };
  });


export const deleteOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    const { error } = await supabase.from("orders").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const moderateReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["approve", "hide", "delete"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const supabase = await assertAdmin(context);
    if (data.action === "delete") {
      const { error } = await supabase.from("reviews").delete().eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await supabase
      .from("reviews")
      .update({ approved: data.action === "approve" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
