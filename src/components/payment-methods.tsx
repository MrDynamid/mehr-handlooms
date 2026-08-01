import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type PaymentMethod = "upi" | "card" | "netbanking" | "wallet" | "cod";

export const UPI_APPS = ["Google Pay", "PhonePe", "Paytm", "BHIM"];
export const BANKS = [
  "HDFC Bank",
  "ICICI Bank",
  "State Bank of India",
  "Axis Bank",
  "Kotak Mahindra",
  "Punjab National Bank",
];
export const WALLETS = ["Paytm Wallet", "Amazon Pay", "Mobikwik", "Freecharge"];

const TABS: { value: PaymentMethod; label: string; icon: typeof Smartphone }[] = [
  { value: "upi", label: "UPI", icon: Smartphone },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "netbanking", label: "Netbanking", icon: Landmark },
  { value: "wallet", label: "Wallet", icon: Wallet },
  { value: "cod", label: "COD", icon: Banknote },
];

function Choice({
  active,
  children,
  onSelect,
}: {
  active: boolean;
  children: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "rounded-md border px-3 py-2.5 text-left text-sm transition-all duration-300",
        active ? "border-primary bg-secondary" : "border-border hover:border-gold",
      )}
    >
      {children}
    </button>
  );
}

export function PaymentMethods({
  method,
  onMethodChange,
  channel,
  onChannelChange,
}: {
  method: PaymentMethod;
  onMethodChange: (method: PaymentMethod) => void;
  channel: string;
  onChannelChange: (channel: string) => void;
}) {
  return (
    <Tabs
      value={method}
      onValueChange={(value) => {
        onMethodChange(value as PaymentMethod);
        onChannelChange("");
      }}
      className="mt-3"
    >
      <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1 sm:grid-cols-5">
        {TABS.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="flex flex-col items-center gap-1 px-1 py-2 text-[11px] tracking-[0.06em] sm:flex-row sm:gap-2 sm:text-xs"
          >
            <Icon width={15} height={15} strokeWidth={1.6} />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="upi" className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {UPI_APPS.map((app) => (
            <Choice key={app} active={channel === app} onSelect={() => onChannelChange(app)}>
              {app}
            </Choice>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="upi-id">Or enter a UPI ID</Label>
          <Input
            id="upi-id"
            inputMode="email"
            placeholder="yourname@upi"
            onChange={(event) => onChannelChange(event.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          You'll approve the payment request in your UPI app.
        </p>
      </TabsContent>

      <TabsContent value="card" className="mt-4 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="card-number">Card number</Label>
          <Input
            id="card-number"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="1234 5678 9012 3456"
            onChange={(event) =>
              onChannelChange(`Card ····${event.target.value.replace(/\D/g, "").slice(-4)}`)
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="card-exp">Expiry</Label>
            <Input id="card-exp" autoComplete="cc-exp" placeholder="MM/YY" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="card-cvc">CVV</Label>
            <Input id="card-cvc" autoComplete="cc-csc" inputMode="numeric" placeholder="•••" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Visa, Mastercard, RuPay and Amex accepted. Card details are never stored.
        </p>
      </TabsContent>

      <TabsContent value="netbanking" className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BANKS.map((bank) => (
            <Choice key={bank} active={channel === bank} onSelect={() => onChannelChange(bank)}>
              {bank}
            </Choice>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          You'll be taken to your bank to authorise the payment.
        </p>
      </TabsContent>

      <TabsContent value="wallet" className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WALLETS.map((wallet) => (
            <Choice
              key={wallet}
              active={channel === wallet}
              onSelect={() => onChannelChange(wallet)}
            >
              {wallet}
            </Choice>
          ))}
        </div>
      </TabsContent>

      <TabsContent value="cod" className="mt-4">
        <div className="rounded-md border border-border bg-secondary/50 p-4 text-sm">
          <p>Pay in cash when your order arrives.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Available on orders up to ₹20,000. Please keep exact change ready.
          </p>
        </div>
      </TabsContent>
    </Tabs>
  );
}