import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BadgeIndianRupee,
  Boxes,
  ClipboardList,
  Mail,
  MessageSquareQuote,
  Percent,
  Star,
  Trash2,
} from "lucide-react";
import {
  deleteBanner,
  deleteCategory,
  deleteCoupon,
  deleteOrder,
  deleteProduct,
  getAdminData,
  moderateReview,
  saveBanner,
  saveCategory,
  saveCoupon,
  saveProduct,
  updateOrder,
} from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR as formatPrice } from "@/lib/format";
import { AdminOverview } from "@/components/admin-overview";


export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Store admin | MEHR" },
      { name: "description", content: "Manage the MEHR catalogue, orders, coupons and reviews." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Store admin | MEHR" },
      { property: "og:description", content: "Internal store management for MEHR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl">Admin unavailable</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {error.message.includes("Forbidden")
          ? "This account doesn't have admin access."
          : "Something went wrong loading the dashboard."}
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Back to store</Link>
      </Button>
    </div>
  ),
});

const ORDER_STATUSES = [
  "placed",
  "confirmed",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;


function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Boxes;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon width={16} height={16} strokeWidth={1.5} />
        <span className="text-xs tracking-wide uppercase">{label}</span>
      </div>
      <p className="mt-2 font-display text-2xl">{value}</p>
    </div>
  );
}

function AdminPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-data"],
    queryFn: () => getAdminData(),
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-data"] });
    queryClient.invalidateQueries({ queryKey: ["storefront"] });
  };

  const mutate = <TInput,>(fn: (input: { data: TInput }) => Promise<unknown>, message: string) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({
      mutationFn: (input: TInput) => fn({ data: input }),
      onSuccess: () => {
        toast.success(message);
        refresh();
      },
      onError: (mutationError: Error) => toast.error(mutationError.message),
    });

  const productM = mutate(saveProduct, "Product saved");
  const productDeleteM = mutate(deleteProduct, "Product removed");
  const categoryM = mutate(saveCategory, "Category saved");
  const categoryDeleteM = mutate(deleteCategory, "Category removed");
  const bannerM = mutate(saveBanner, "Banner saved");
  const bannerDeleteM = mutate(deleteBanner, "Banner removed");
  const couponM = mutate(saveCoupon, "Coupon saved");
  const couponDeleteM = mutate(deleteCoupon, "Coupon removed");
  const orderM = mutate(updateOrder, "Order updated");
  const orderDeleteM = mutate(deleteOrder, "Order removed");
  const reviewM = mutate(moderateReview, "Review updated");

  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);

  const emptyProduct = useMemo(
    () => ({
      slug: "",
      name: "",
      description: "",
      details: "",
      fabric: "",
      care: "",
      price: 0,
      compare_at_price: null,
      category_slug: data?.categories?.[0]?.slug ?? "",
      images: [],
      colors: [],
      sizes: [],
      badge: "",
      featured: false,
      stock: 0,
    }),
    [data],
  );

  if (error) throw error;
  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="h-8 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  const product = (editing?.["__type"] === "product" ? editing : null) as any;
  const category = (editing?.["__type"] === "category" ? editing : null) as any;
  const banner = (editing?.["__type"] === "banner" ? editing : null) as any;
  const coupon = (editing?.["__type"] === "coupon" ? editing : null) as any;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-eyebrow text-primary">Store control</p>
          <h1 className="mt-2 font-display text-4xl">Admin dashboard</h1>
        </div>
        <Button variant="outline" onClick={refresh}>
          Refresh data
        </Button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat icon={BadgeIndianRupee} label="Revenue" value={formatPrice(data.stats.revenue)} />
        <Stat icon={ClipboardList} label="Orders" value={data.stats.orderCount} />
        <Stat icon={ClipboardList} label="To pack" value={data.stats.pending} />
        <Stat icon={Boxes} label="Products" value={data.stats.products} />
        <Stat icon={Boxes} label="Low stock" value={data.stats.lowStock} />
        <Stat icon={Mail} label="Subscribers" value={data.stats.subscribers} />
      </div>

      <Tabs defaultValue="overview" className="mt-10">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="banners">Banners</TabsTrigger>
          <TabsTrigger value="coupons">Coupons</TabsTrigger>
          <TabsTrigger value="reviews">Reviews</TabsTrigger>
          <TabsTrigger value="subscribers">Newsletter</TabsTrigger>
        </TabsList>

        {/* OVERVIEW */}
        <TabsContent value="overview" className="mt-6">
          <AdminOverview
            orders={data.orders}
            subscribers={data.subscribers}
            products={data.products}
          />
        </TabsContent>



        {/* ORDERS */}
        <TabsContent value="orders" className="mt-6 space-y-3">
          {data.orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet.</p>
          ) : null}
          {data.orders.map((order: any) => (
            <div key={order.id} className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-medium">
                    {order.order_number} · {order.full_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {order.email} · {order.city}, {order.state} {order.pincode}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(order.created_at).toLocaleString("en-IN")} ·{" "}
                    {order.payment_method.toUpperCase()} · {order.payment_status}
                  </p>
                </div>
                <p className="font-display text-xl">{formatPrice(order.total)}</p>
              </div>

              <ul className="mt-3 grid gap-1 text-xs text-muted-foreground">
                {(Array.isArray(order.items) ? order.items : []).map((item: any, index: number) => (
                  <li key={index}>
                    {item.quantity} × {item.name} ({item.size}
                    {item.color ? `, ${item.color}` : ""})
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div className="w-40">
                  <Label className="text-xs">Status</Label>
                  <Select
                    defaultValue={order.status}
                    onValueChange={(value) =>
                      orderM.mutate({
                        id: order.id,
                        status: value,
                        tracking_number: order.tracking_number ?? "",
                        courier: order.courier ?? "",
                      } as any)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORDER_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {status.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-40">
                  <Label className="text-xs">Payment</Label>
                  <Select
                    defaultValue={order.payment_status}
                    onValueChange={(value) =>
                      orderM.mutate({
                        id: order.id,
                        status: order.status,
                        payment_status: value,
                        tracking_number: order.tracking_number ?? "",
                        courier: order.courier ?? "",
                      } as any)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["pending", "paid", "refunded", "failed"].map((status) => (
                        <SelectItem key={status} value={status}>
                          {status}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    orderM.mutate({
                      id: order.id,
                      status: order.status,
                      tracking_number: (formData.get("tracking") as string) ?? "",
                      courier: (formData.get("courier") as string) ?? "",
                    } as any);
                  }}
                >
                  <div>
                    <Label className="text-xs">Tracking</Label>
                    <Input
                      name="tracking"
                      defaultValue={order.tracking_number ?? ""}
                      className="w-44"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Courier</Label>
                    <Input
                      name="courier"
                      placeholder="Bluedart, Delhivery…"
                      defaultValue={order.courier ?? ""}
                      className="w-44"
                    />
                  </div>
                  <Button type="submit" variant="outline">
                    Save
                  </Button>
                </form>

                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => orderDeleteM.mutate({ id: order.id } as any)}
                >
                  <Trash2 width={16} height={16} />
                </Button>
              </div>
            </div>
          ))}
        </TabsContent>

        {/* PRODUCTS */}
        <TabsContent value="products" className="mt-6">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-2">
              {data.products.map((row: any) => (
                <div
                  key={row.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <img
                    src={row.images?.[0] ?? "/images/hero.jpg"}
                    alt={row.name}
                    width={48}
                    height={64}
                    loading="lazy"
                    className="h-16 w-12 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(row.price)} · {row.category_slug} · stock {row.stock}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setEditing({ ...row, __type: "product" })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => productDeleteM.mutate({ id: row.id } as any)}
                  >
                    <Trash2 width={16} height={16} />
                  </Button>
                </div>
              ))}
            </div>

            <form
              className="h-fit space-y-3 rounded-lg border border-border bg-card p-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const listOf = (key: string) =>
                  String(form.get(key) ?? "")
                    .split(",")
                    .map((value) => value.trim())
                    .filter(Boolean);
                productM.mutate({
                  ...(product?.id ? { id: product.id } : {}),
                  slug: String(form.get("slug")),
                  name: String(form.get("name")),
                  description: String(form.get("description") ?? ""),
                  details: String(form.get("details") ?? ""),
                  fabric: String(form.get("fabric") ?? ""),
                  care: String(form.get("care") ?? ""),
                  price: Number(form.get("price") ?? 0),
                  compare_at_price: Number(form.get("compare_at_price") ?? 0) || null,
                  category_slug: String(form.get("category_slug")),
                  images: listOf("images"),
                  colors: listOf("colors"),
                  sizes: listOf("sizes"),
                  badge: String(form.get("badge") ?? ""),
                  featured: form.get("featured") === "on",
                  stock: Number(form.get("stock") ?? 0),
                } as any);
                setEditing(null);
                event.currentTarget.reset();
              }}
              key={product?.id ?? "new-product"}
            >
              <p className="font-display text-lg">{product ? "Edit product" : "New product"}</p>
              {(
                [
                  ["name", "Name", product?.name ?? emptyProduct.name],
                  ["slug", "Slug", product?.slug ?? ""],
                  ["price", "Price (₹)", product?.price ?? 0],
                  ["compare_at_price", "Compare at (₹)", product?.compare_at_price ?? ""],
                  ["stock", "Stock", product?.stock ?? 0],
                  ["images", "Images (comma separated)", (product?.images ?? []).join(", ")],
                  ["colors", "Colours", (product?.colors ?? []).join(", ")],
                  ["sizes", "Sizes", (product?.sizes ?? []).join(", ")],
                  ["fabric", "Fabric", product?.fabric ?? ""],
                  ["care", "Care", product?.care ?? ""],
                  ["badge", "Badge", product?.badge ?? ""],
                ] as const
              ).map(([name, label, value]) => (
                <div key={name} className="space-y-1">
                  <Label className="text-xs">{label}</Label>
                  <Input name={name} defaultValue={value as string} />
                </div>
              ))}
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <select
                  name="category_slug"
                  defaultValue={product?.category_slug ?? emptyProduct.category_slug}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {data.categories.map((item: any) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <Textarea name="description" defaultValue={product?.description ?? ""} rows={4} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Details</Label>
                <Textarea name="details" defaultValue={product?.details ?? ""} rows={2} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="featured"
                  defaultChecked={Boolean(product?.featured)}
                />
                Featured on home page
              </label>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1">
                  Save product
                </Button>
                {product ? (
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </div>
        </TabsContent>

        {/* CATEGORIES */}
        <TabsContent value="categories" className="mt-6">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-2">
              {data.categories.map((row: any) => (
                <div
                  key={row.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      /{row.slug} · position {row.position}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setEditing({ ...row, __type: "category" })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => categoryDeleteM.mutate({ id: row.id } as any)}
                  >
                    <Trash2 width={16} height={16} />
                  </Button>
                </div>
              ))}
            </div>
            <form
              key={category?.id ?? "new-category"}
              className="h-fit space-y-3 rounded-lg border border-border bg-card p-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                categoryM.mutate({
                  ...(category?.id ? { id: category.id } : {}),
                  slug: String(form.get("slug")),
                  name: String(form.get("name")),
                  tagline: String(form.get("tagline") ?? ""),
                  image: String(form.get("image") ?? ""),
                  position: Number(form.get("position") ?? 0),
                } as any);
                setEditing(null);
              }}
            >
              <p className="font-display text-lg">{category ? "Edit category" : "New category"}</p>
              {(
                [
                  ["name", "Name", category?.name ?? ""],
                  ["slug", "Slug", category?.slug ?? ""],
                  ["tagline", "Tagline", category?.tagline ?? ""],
                  ["image", "Image path", category?.image ?? ""],
                  ["position", "Position", category?.position ?? 0],
                ] as const
              ).map(([name, label, value]) => (
                <div key={name} className="space-y-1">
                  <Label className="text-xs">{label}</Label>
                  <Input name={name} defaultValue={value as string} />
                </div>
              ))}
              <Button type="submit" className="w-full">
                Save category
              </Button>
            </form>
          </div>
        </TabsContent>

        {/* BANNERS */}
        <TabsContent value="banners" className="mt-6">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-2">
              {data.banners.map((row: any) => (
                <div
                  key={row.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.active ? "Active" : "Hidden"} · position {row.position}
                    </p>
                  </div>
                  <Switch
                    checked={row.active}
                    onCheckedChange={(checked) =>
                      bannerM.mutate({ ...row, active: checked, __type: undefined } as any)
                    }
                  />
                  <Button variant="outline" onClick={() => setEditing({ ...row, __type: "banner" })}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => bannerDeleteM.mutate({ id: row.id } as any)}
                  >
                    <Trash2 width={16} height={16} />
                  </Button>
                </div>
              ))}
            </div>
            <form
              key={banner?.id ?? "new-banner"}
              className="h-fit space-y-3 rounded-lg border border-border bg-card p-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                bannerM.mutate({
                  ...(banner?.id ? { id: banner.id } : {}),
                  eyebrow: String(form.get("eyebrow") ?? ""),
                  title: String(form.get("title")),
                  subtitle: String(form.get("subtitle") ?? ""),
                  cta_label: String(form.get("cta_label") ?? ""),
                  cta_href: String(form.get("cta_href") ?? ""),
                  image: String(form.get("image") ?? ""),
                  active: form.get("active") === "on",
                  position: Number(form.get("position") ?? 0),
                } as any);
                setEditing(null);
              }}
            >
              <p className="font-display text-lg">{banner ? "Edit banner" : "New banner"}</p>
              {(
                [
                  ["title", "Title", banner?.title ?? ""],
                  ["eyebrow", "Eyebrow", banner?.eyebrow ?? ""],
                  ["subtitle", "Subtitle", banner?.subtitle ?? ""],
                  ["cta_label", "Button label", banner?.cta_label ?? ""],
                  ["cta_href", "Button link", banner?.cta_href ?? ""],
                  ["image", "Image path", banner?.image ?? ""],
                  ["position", "Position", banner?.position ?? 0],
                ] as const
              ).map(([name, label, value]) => (
                <div key={name} className="space-y-1">
                  <Label className="text-xs">{label}</Label>
                  <Input name={name} defaultValue={value as string} />
                </div>
              ))}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={banner?.active ?? true} />
                Active
              </label>
              <Button type="submit" className="w-full">
                Save banner
              </Button>
            </form>
          </div>
        </TabsContent>

        {/* COUPONS */}
        <TabsContent value="coupons" className="mt-6">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-2">
              {data.coupons.map((row: any) => (
                <div
                  key={row.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <Percent width={16} height={16} className="text-gold" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{row.code}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.label} · {row.type === "percentage" ? `${row.value}%` : formatPrice(row.value)} ·
                      min {formatPrice(row.min_order)} · {row.active ? "active" : "off"}
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => setEditing({ ...row, __type: "coupon" })}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => couponDeleteM.mutate({ id: row.id } as any)}
                  >
                    <Trash2 width={16} height={16} />
                  </Button>
                </div>
              ))}
            </div>
            <form
              key={coupon?.id ?? "new-coupon"}
              className="h-fit space-y-3 rounded-lg border border-border bg-card p-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                couponM.mutate({
                  ...(coupon?.id ? { id: coupon.id } : {}),
                  code: String(form.get("code")),
                  label: String(form.get("label")),
                  type: String(form.get("type")),
                  value: Number(form.get("value") ?? 0),
                  min_order: Number(form.get("min_order") ?? 0),
                  active: form.get("active") === "on",
                } as any);
                setEditing(null);
              }}
            >
              <p className="font-display text-lg">{coupon ? "Edit coupon" : "New coupon"}</p>
              {(
                [
                  ["code", "Code", coupon?.code ?? ""],
                  ["label", "Label", coupon?.label ?? ""],
                  ["value", "Value", coupon?.value ?? 0],
                  ["min_order", "Minimum order", coupon?.min_order ?? 0],
                ] as const
              ).map(([name, label, value]) => (
                <div key={name} className="space-y-1">
                  <Label className="text-xs">{label}</Label>
                  <Input name={name} defaultValue={value as string} />
                </div>
              ))}
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <select
                  name="type"
                  defaultValue={coupon?.type ?? "percentage"}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed amount</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={coupon?.active ?? true} />
                Active
              </label>
              <Button type="submit" className="w-full">
                Save coupon
              </Button>
            </form>
          </div>
        </TabsContent>

        {/* REVIEWS */}
        <TabsContent value="reviews" className="mt-6 space-y-2">
          {data.reviews.map((row: any) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3"
            >
              <MessageSquareQuote width={16} height={16} className="text-gold" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {row.title ?? "Review"} · {row.author_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.product_slug} · <Star width={11} height={11} className="inline" /> {row.rating} ·{" "}
                  {row.body}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() =>
                  reviewM.mutate({
                    id: row.id,
                    action: row.approved ? "hide" : "approve",
                  } as any)
                }
              >
                {row.approved ? "Hide" : "Approve"}
              </Button>
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => reviewM.mutate({ id: row.id, action: "delete" } as any)}
              >
                <Trash2 width={16} height={16} />
              </Button>
            </div>
          ))}
        </TabsContent>

        {/* SUBSCRIBERS */}
        <TabsContent value="subscribers" className="mt-6">
          <div className="rounded-lg border border-border bg-card">
            {data.subscribers.map((row: any) => (
              <div
                key={row.id}
                className="flex items-center justify-between border-b border-border px-4 py-2 text-sm last:border-0"
              >
                <span>{row.email}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleDateString("en-IN")}
                </span>
              </div>
            ))}
            {data.subscribers.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">No subscribers yet.</p>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
