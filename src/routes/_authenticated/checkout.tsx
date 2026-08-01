import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, ShieldCheck, Tag, Truck } from "lucide-react";
import { getAddresses, getProfile, placeOrder, validateCoupon } from "@/lib/account.functions";
import { useCart } from "@/lib/cart";
import { formatINR, shippingFor } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { PaymentMethods, type PaymentMethod } from "@/components/payment-methods";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout | MEHR" },
      {
        name: "description",
        content: "Complete your MEHR order with UPI, cards, netbanking or cash on delivery.",
      },
      { property: "og:title", content: "Checkout | MEHR" },
      { property: "og:description", content: "Secure checkout for handloom Indian womenswear." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Checkout,
});

const PINCODE = /^[1-9]\d{5}$/;
const PHONE = /^[6-9]\d{9}$/;
const UPI_ID = /^[\w.\-]{2,64}@[a-zA-Z]{2,32}$/;

/** Luhn check so obviously-bogus card numbers never reach the payment step. */
function luhnValid(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

function Checkout() {
  const { items, subtotal, clear } = useCart();
  const navigate = useNavigate();
  const submit = useServerFn(placeOrder);
  const checkCoupon = useServerFn(validateCoupon);
  const fetchProfile = useServerFn(getProfile);
  const fetchAddresses = useServerFn(getAddresses);

  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [channel, setChannel] = useState("");
  const [card, setCard] = useState({ number: "", expiry: "", cvv: "", name: "" });
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; label: string; discount: number } | null>(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [prefilled, setPrefilled] = useState(false);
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

  const { data: profile } = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const { data: addresses } = useQuery({ queryKey: ["addresses"], queryFn: () => fetchAddresses() });

  // Prefill once from the saved profile/address so returning customers barely type.
  useEffect(() => {
    if (prefilled || !profile) return;
    const address = addresses?.[0] ?? profile.address;
    setForm((current) => ({
      ...current,
      full_name: current.full_name || profile.profile?.full_name || address?.full_name || "",
      phone: current.phone || profile.profile?.phone || address?.phone || "",
      line1: current.line1 || address?.line1 || "",
      line2: current.line2 || address?.line2 || "",
      city: current.city || address?.city || "",
      state: current.state || address?.state || "",
      pincode: current.pincode || address?.pincode || "",
    }));
    setPrefilled(true);
  }, [profile, addresses, prefilled]);

  const shipping = shippingFor(subtotal);
  const discount = coupon?.discount ?? 0;
  const total = Math.max(0, subtotal + shipping - discount);

  const couponMutation = useMutation({
    mutationFn: () => checkCoupon({ data: { code: couponInput.trim(), subtotal } }),
    onSuccess: (result) => {
      if (!result.ok) {
        setCoupon(null);
        toast.error(result.reason);
        return;
      }
      setCoupon({ code: result.code, label: result.label, discount: result.discount });
      toast.success(`${result.code} applied — you saved ${formatINR(result.discount)}.`);
    },
    onError: () => toast.error("We couldn't check that code. Try again."),
  });

  const mutation = useMutation({
    mutationFn: () =>
      submit({
        data: {
          ...form,
          coupon_code: coupon?.code ?? "",
          payment_method: method,
          payment_channel: channel,
          save_address: saveAddress,
          items,
        },
      }),
    onSuccess: (order) => {
      clear();
      toast.success(`Order ${order.order_number} placed. Thank you!`);
      navigate({ to: "/orders", search: { placed: order.order_number } });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Order failed."),
  });

  const paymentIssue = useMemo(() => {
    if (method === "card") {
      if (!luhnValid(card.number)) return "Enter a valid card number.";
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) return "Card expiry must be MM/YY.";
      const [mm, yy] = card.expiry.split("/");
      const expires = new Date(2000 + Number(yy), Number(mm), 0, 23, 59, 59);
      if (expires < new Date()) return "That card has expired.";
      if (!/^\d{3,4}$/.test(card.cvv)) return "Enter the 3-digit CVV.";
      if (card.name.trim().length < 3) return "Enter the name printed on the card.";
      return null;
    }
    if (method === "upi") {
      if (!channel) return "Pick a UPI app or enter your UPI ID.";
      if (channel.includes("@") && !UPI_ID.test(channel)) return "That UPI ID doesn't look right.";
      return null;
    }
    if (method === "netbanking" && !channel) return "Choose your bank.";
    if (method === "wallet" && !channel) return "Choose a wallet.";
    return null;
  }, [method, channel, card]);

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!PHONE.test(form.phone.replace(/\D/g, "").slice(-10))) {
      toast.error("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!PINCODE.test(form.pincode.trim())) {
      toast.error("Enter a valid 6-digit PIN code.");
      return;
    }
    if (paymentIssue) {
      toast.error(paymentIssue);
      return;
    }
    mutation.mutate();
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="font-display text-3xl">Your bag is empty</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Add a piece you love and it'll be waiting here.
        </p>
        <Button asChild className="mt-6">
          <Link to="/shop" search={{}}>
            Browse the collection
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl">Checkout</h1>
      <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck width={14} height={14} strokeWidth={1.6} />
        Encrypted checkout · prices verified on our server before payment
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <form className="space-y-4" onSubmit={onSubmit}>
          {addresses && addresses.length > 0 ? (
            <div className="rounded-lg border border-border bg-card p-4">
              <p className="text-eyebrow text-muted-foreground">Saved addresses</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {addresses.slice(0, 4).map((address) => {
                  const active = form.line1 === address.line1 && form.pincode === address.pincode;
                  return (
                    <button
                      key={address.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          full_name: address.full_name,
                          phone: address.phone ?? current.phone,
                          line1: address.line1,
                          line2: address.line2 ?? "",
                          city: address.city,
                          state: address.state,
                          pincode: address.pincode,
                        }))
                      }
                      className={cn(
                        "rounded-md border p-3 text-left text-xs transition-colors",
                        active ? "border-primary bg-secondary" : "border-border hover:border-gold",
                      )}
                    >
                      <span className="block font-medium">{address.full_name}</span>
                      <span className="block text-muted-foreground">
                        {address.line1}, {address.city} {address.pincode}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["full_name", "Full name", "text"],
                ["email", "Email", "email"],
                ["phone", "Phone", "tel"],
                ["pincode", "PIN code", "text"],
              ] as const
            ).map(([key, label, type]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  required
                  type={type}
                  inputMode={key === "phone" || key === "pincode" ? "numeric" : undefined}
                  autoComplete={
                    key === "full_name"
                      ? "name"
                      : key === "email"
                        ? "email"
                        : key === "phone"
                          ? "tel"
                          : "postal-code"
                  }
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="line1">Address</Label>
            <Input
              id="line1"
              required
              autoComplete="address-line1"
              value={form.line1}
              onChange={(e) => setForm({ ...form, line1: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="line2">Apartment, landmark (optional)</Label>
            <Input
              id="line2"
              autoComplete="address-line2"
              value={form.line2}
              onChange={(e) => setForm({ ...form, line2: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                required
                autoComplete="address-level2"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">State</Label>
              <Input
                id="state"
                required
                autoComplete="address-level1"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={saveAddress}
              onChange={(event) => setSaveAddress(event.target.checked)}
              className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
            />
            Save this address for faster checkout next time
          </label>

          <fieldset className="mt-4">
            <legend className="text-eyebrow text-muted-foreground">Payment</legend>
            <PaymentMethods
              method={method}
              onMethodChange={setMethod}
              channel={channel}
              onChannelChange={setChannel}
              card={card}
              onCardChange={setCard}
            />
            {paymentIssue ? (
              <p className="mt-2 text-xs text-destructive" role="alert">
                {paymentIssue}
              </p>
            ) : null}
          </fieldset>

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={mutation.isPending}>
            {mutation.isPending ? (
              <>
                <Loader2 className="animate-spin" width={16} height={16} /> Processing…
              </>
            ) : (
              `${method === "cod" ? "Place order" : "Pay"} · ${formatINR(total)}`
            )}
          </Button>
        </form>

        <aside className="h-fit rounded-lg border border-border bg-card p-5 lg:sticky lg:top-24">
          <h2 className="font-display text-xl">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {items.map((item) => (
              <li
                key={`${item.slug}-${item.size}-${item.color}`}
                className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 text-sm"
              >
                <img
                  src={item.image}
                  alt=""
                  width={96}
                  height={120}
                  loading="lazy"
                  className="h-14 w-12 rounded object-cover"
                />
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

          <div className="flex gap-2">
            <Input
              aria-label="Coupon code"
              placeholder="Coupon code"
              value={couponInput}
              onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
            />
            <Button
              type="button"
              variant="outline"
              disabled={couponMutation.isPending || couponInput.trim().length < 2}
              onClick={() => couponMutation.mutate()}
            >
              Apply
            </Button>
          </div>
          {coupon ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-primary">
              <Check width={13} height={13} /> {coupon.code} — {coupon.label}
              <button
                type="button"
                className="link-underline ml-auto text-muted-foreground"
                onClick={() => {
                  setCoupon(null);
                  setCouponInput("");
                }}
              >
                Remove
              </button>
            </p>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Tag width={13} height={13} /> Try FIRST10 for 10% off your first order.
            </p>
          )}

          <Separator className="my-4" />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>{formatINR(subtotal)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between text-primary">
                <dt>Discount ({coupon?.code})</dt>
                <dd>−{formatINR(discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd>{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-medium">
              <dt>Total</dt>
              <dd>{formatINR(total)}</dd>
            </div>
          </dl>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Truck width={14} height={14} strokeWidth={1.6} />
            Dispatched within 48 hours · 7-day returns
          </p>
        </aside>
      </div>
    </div>
  );
}
