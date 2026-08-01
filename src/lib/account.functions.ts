import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const cartItemSchema = z.object({
  slug: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  image: z.string().max(500),
  price: z.number().int().min(0),
  size: z.string().max(40),
  color: z.string().max(60),
  quantity: z.number().int().min(1).max(20),
});

export const getWishlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("wishlist")
      .select("product_slug, created_at, products(*)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const toggleWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data, context }) => {
    const existing = await context.supabase
      .from("wishlist")
      .select("id")
      .eq("product_slug", data.slug)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (existing.data) {
      const { error } = await context.supabase.from("wishlist").delete().eq("id", existing.data.id);
      if (error) throw new Error(error.message);
      return { saved: false };
    }

    const { error } = await context.supabase
      .from("wishlist")
      .insert({ product_slug: data.slug, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { saved: true };
  });

export const getWishlistSlugs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("wishlist").select("product_slug");
    return (data ?? []).map((row) => row.product_slug);
  });

export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        full_name: z.string().min(2).max(120),
        email: z.string().email().max(255),
        phone: z.string().min(6).max(20),
        line1: z.string().min(4).max(200),
        line2: z.string().max(200).optional().default(""),
        city: z.string().min(2).max(80),
        state: z.string().min(2).max(80),
        pincode: z.string().min(4).max(10),
        coupon_code: z.string().max(40).optional().default(""),
        payment_method: z.enum(["upi", "card", "netbanking", "wallet", "cod"]),
        payment_channel: z.string().max(60).optional().default(""),
        save_address: z.boolean().optional().default(true),

        items: z.array(cartItemSchema).min(1).max(40),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { createPublicClient } = await import("./supabase-public.server");
    const pub = createPublicClient();

    // Re-price server side against the live catalogue; never trust client prices.
    const { data: products, error: productError } = await pub
      .from("products")
      .select("slug, name, price, images, stock")
      .in(
        "slug",
        data.items.map((item) => item.slug),
      );
    if (productError) throw new Error(productError.message);

    const bySlug = new Map((products ?? []).map((p) => [p.slug, p]));
    const items = data.items.map((item) => {
      const product = bySlug.get(item.slug);
      if (!product) throw new Error(`${item.name} is no longer available.`);
      return {
        slug: product.slug,
        name: product.name,
        image: product.images[0] ?? item.image,
        price: product.price,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
      };
    });

    // Block the order before taking money when something sold out meanwhile.
    const outOfStock = items.filter((item) => {
      const product = bySlug.get(item.slug);
      return !product || product.stock < item.quantity;
    });
    if (outOfStock.length > 0) {
      throw new Error(
        `${outOfStock.map((item) => item.name).join(", ")} just sold out. Please update your bag.`,
      );
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shipping = subtotal >= 2999 ? 0 : 149;

    let discount = 0;
    let couponCode: string | null = null;
    if (data.coupon_code) {
      const { data: coupon } = await pub
        .from("coupons")
        .select("*")
        .eq("code", data.coupon_code.toUpperCase())
        .eq("active", true)
        .maybeSingle();
      if (coupon && subtotal >= coupon.min_order) {
        discount =
          coupon.type === "percentage"
            ? Math.round((subtotal * coupon.value) / 100)
            : Math.min(coupon.value, subtotal);
        couponCode = coupon.code;
      }
    }

    const total = Math.max(0, subtotal + shipping - discount);
    const isCod = data.payment_method === "cod";

    const { data: order, error } = await context.supabase
      .from("orders")
      .insert({
        user_id: context.userId,
        email: data.email,
        full_name: data.full_name,
        phone: data.phone,
        line1: data.line1,
        line2: data.line2 || null,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        items,
        subtotal,
        shipping,
        discount,
        coupon_code: couponCode,
        total,
        payment_method: data.payment_method,
        payment_status: isCod ? "pending" : "paid",
        status: "placed",
        status_history: [{ status: "placed", at: new Date().toISOString() }],
      })
      .select("id, order_number, total, payment_method, payment_status")
      .single();

    if (error) throw new Error(error.message);

    // Record the payment attempt so every order has an auditable transaction row.
    await context.supabase.from("payment_transactions").insert({
      order_id: order.id,
      user_id: context.userId,
      method: data.payment_method,
      channel: data.payment_channel || null,
      amount: total,
      status: isCod ? "pending" : "captured",
    });

    // Keep the shipping address on file so the next checkout is one tap.
    if (data.save_address) {
      const existing = await context.supabase
        .from("addresses")
        .select("id")
        .eq("user_id", context.userId)
        .eq("line1", data.line1)
        .eq("pincode", data.pincode)
        .maybeSingle();
      if (!existing.data) {
        await context.supabase.from("addresses").insert({
          user_id: context.userId,
          full_name: data.full_name,
          phone: data.phone,
          line1: data.line1,
          line2: data.line2 || null,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          is_default: true,
        });
      }
    }

    // Decrement stock with the privileged client — customers cannot write to products.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await Promise.all(
      items.map((item) => {
        const product = bySlug.get(item.slug);
        return supabaseAdmin
          .from("products")
          .update({ stock: Math.max(0, (product?.stock ?? 0) - item.quantity) })
          .eq("slug", item.slug);
      }),
    );

    return order;
  });

export const validateCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ code: z.string().trim().min(2).max(40), subtotal: z.number().int().min(0) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./supabase-public.server");
    const { data: coupon } = await createPublicClient()
      .from("coupons")
      .select("code, label, type, value, min_order")
      .eq("code", data.code.toUpperCase())
      .eq("active", true)
      .maybeSingle();

    if (!coupon) return { ok: false as const, reason: "That code isn't valid." };
    if (data.subtotal < coupon.min_order) {
      return {
        ok: false as const,
        reason: `Add ₹${(coupon.min_order - data.subtotal).toLocaleString("en-IN")} more to use ${coupon.code}.`,
      };
    }
    const discount =
      coupon.type === "percentage"
        ? Math.round((data.subtotal * coupon.value) / 100)
        : Math.min(coupon.value, data.subtotal);
    return { ok: true as const, code: coupon.code, label: coupon.label, discount };
  });

export const getAddresses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("addresses")
      .select("*")
      .eq("user_id", context.userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    return data ?? [];
  });


export const getOrderTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const [order, events, payments] = await Promise.all([
      context.supabase
        .from("orders")
        .select("*")
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("order_events")
        .select("*")
        .eq("order_id", data.id)
        .order("created_at", { ascending: true }),
      context.supabase
        .from("payment_transactions")
        .select("*")
        .eq("order_id", data.id)
        .order("created_at", { ascending: false }),
    ]);

    if (!order.data) throw new Error("Order not found.");
    return {
      order: order.data,
      events: events.data ?? [],
      payments: payments.data ?? [],
    };
  });

export const getOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const cancelOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: current } = await context.supabase
      .from("orders")
      .select("status, status_history")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!current) throw new Error("We couldn't find that order.");
    if (!["placed", "confirmed"].includes(current.status)) {
      throw new Error(
        current.status === "cancelled"
          ? "This order is already cancelled."
          : "This order has already shipped, so it can't be cancelled. Please use returns instead.",
      );
    }

    const history = Array.isArray(current.status_history) ? current.status_history : [];
    const { error } = await context.supabase
      .from("orders")
      .update({
        status: "cancelled",
        status_history: [...history, { status: "cancelled", at: new Date().toISOString() }],
      })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .in("status", ["placed", "confirmed"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


export const submitReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        product_slug: z.string().min(1).max(120),
        rating: z.number().int().min(1).max(5),
        title: z.string().max(120).optional().default(""),
        body: z.string().min(4).max(1500),
        author_name: z.string().min(2).max(80),
        image_path: z.string().max(300).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reviews").insert({
      product_slug: data.product_slug,
      user_id: context.userId,
      rating: data.rating,
      title: data.title || null,
      body: data.body,
      author_name: data.author_name,
      verified: true,
      image_url: data.image_path || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, address, orders] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("id", context.userId).maybeSingle(),
      context.supabase
        .from("addresses")
        .select("*")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      context.supabase.from("orders").select("id").eq("user_id", context.userId),
    ]);
    return {
      profile: profile.data,
      address: address.data,
      orderCount: orders.data?.length ?? 0,
    };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ full_name: z.string().min(2).max(120), phone: z.string().max(20).optional().default("") })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .upsert({ id: context.userId, full_name: data.full_name, phone: data.phone || null });
    if (error) throw new Error(error.message);
    return { ok: true };
  });