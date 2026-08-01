import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { placeOrder } from "@/lib/account.functions";
import { useCart } from "@/lib/cart";
import { formatINR, shippingFor } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { PaymentMethods, type PaymentMethod } from "@/components/payment-methods";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout | MEHR" },
      { name: "description", content: "Complete your MEHR order with UPI, cards, netbanking or cash on delivery." },
      { property: "og:title", content: "Checkout | MEHR" },
      { property: "og:description", content: "Secure checkout for handloom Indian womenswear." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Checkout,
});

function Checkout() {
  const { items, subtotal, clear } = useCart();
  const navigate = useNavigate();
  const submit = useServerFn(placeOrder);
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [channel, setChannel] = useState("");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
  });

  const shipping = shippingFor(subtotal);
  const total = subtotal + shipping;

  const mutation = useMutation({
    mutationFn: () =>
      submit({
        data: { ...form, payment_method: method, payment_channel: channel, items },
      }),
    onSuccess: (order) => {
      clear();
      toast.success(`Order ${order.order_number} placed. Thank you!`);
      navigate({ to: "/orders" });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Order failed."),
  });

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="font-display text-3xl">Your bag is empty</h1>
        <Button asChild className="mt-6">
          <Link to="/shop">Browse the collection</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl">Checkout</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["full_name", "Full name"],
                ["email", "Email"],
                ["phone", "Phone"],
                ["pincode", "PIN code"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  required
                  type={key === "email" ? "email" : "text"}
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="line1">Address</Label>
            <Input id="line1" required value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="line2">Apartment, landmark (optional)</Label>
            <Input id="line2" value={form.line2} onChange={(e) => setForm({ ...form, line2: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Input id="city" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">State</Label>
              <Input id="state" required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className="text-eyebrow text-muted-foreground">Payment</legend>
            <PaymentMethods
              method={method}
              onMethodChange={setMethod}
              channel={channel}
              onChannelChange={setChannel}
            />
          </fieldset>

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={mutation.isPending}>
            {mutation.isPending
              ? "Processing…"
              : `${method === "cod" ? "Place order" : "Pay"} · ${formatINR(total)}`}
          </Button>
        </form>

        <aside className="h-fit rounded-lg border border-border bg-card p-5">
          <h2 className="font-display text-xl">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {items.map((item) => (
              <li key={`${item.slug}-${item.size}-${item.color}`} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <img src={item.image} alt="" width={96} height={120} className="h-14 w-12 rounded object-cover" />
                <div className="min-w-0">
                  <p className="truncate">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.size} · Qty {item.quantity}
                  </p>
                </div>
                <span className="shrink-0 text-xs">{formatINR(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <Separator className="my-4" />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>{formatINR(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd>{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-medium">
              <dt>Total</dt>
              <dd>{formatINR(total)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
