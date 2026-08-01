import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";

import { cancelOrder, getOrders } from "@/lib/account.functions";
import { formatINR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { OrderTracker } from "@/components/order-tracker";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<string, string> = {
  placed: "bg-secondary text-foreground",
  confirmed: "bg-secondary text-foreground",
  packed: "bg-gold/20 text-foreground",
  shipped: "bg-gold/25 text-foreground",
  out_for_delivery: "bg-gold/30 text-foreground",
  delivered: "bg-primary text-primary-foreground",
  cancelled: "bg-destructive/15 text-destructive",
};

export const Route = createFileRoute("/_authenticated/orders")({
  validateSearch: z.object({ placed: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Your orders | MEHR" },
      { name: "description", content: "Track your MEHR orders and delivery status." },
      { property: "og:title", content: "Your orders | MEHR" },
      { property: "og:description", content: "Order history and tracking for your MEHR purchases." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Orders,
});

function Orders() {
  const fetchOrders = useServerFn(getOrders);
  const cancel = useServerFn(cancelOrder);
  const queryClient = useQueryClient();
  const { placed } = Route.useSearch();
  const { data, isPending } = useQuery({
    queryKey: ["orders"],
    queryFn: () => fetchOrders(),
    refetchInterval: 60_000,
  });
  const [openId, setOpenId] = useState<string | null>(null);

  // Open the freshly placed order automatically so the confirmation is visible.
  useEffect(() => {
    if (!placed || !data) return;
    const match = data.find((order) => order.order_number === placed);
    if (match) setOpenId((current) => current ?? match.id);
  }, [placed, data]);

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancel({ data: { id } }),
    onSuccess: (_result, id) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order-tracking", id] });
      toast.success("Order cancelled.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't cancel this order."),
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      {placed ? (
        <div className="mb-8 flex items-start gap-3 rounded-lg border border-primary/30 bg-secondary/60 p-5">
          <CheckCircle2 width={20} height={20} strokeWidth={1.6} className="mt-0.5 text-primary" />
          <div>
            <p className="font-display text-xl">Thank you — your order is confirmed</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Order {placed} is being prepared at our atelier. You'll get an email as soon as it
              ships, and you can follow every step below.
            </p>
          </div>
        </div>
      ) : null}
      <h1 className="font-display text-4xl">Your orders</h1>

      {isPending ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      ) : (data?.length ?? 0) === 0 ? (
        <div className="mt-8">
          <p className="text-sm text-muted-foreground">You haven't placed an order yet.</p>
          <Button asChild className="mt-6">
            <Link to="/shop">Start shopping</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {data!.map((order) => {
            const open = openId === order.id;
            return (
              <li key={order.id} className="rounded-lg border border-border bg-card p-4 sm:p-5">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : order.id)}
                  aria-expanded={open}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{order.order_number}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{new Date(order.created_at).toLocaleDateString("en-IN")}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase",
                          STATUS_TONE[order.status] ?? "bg-secondary",
                        )}
                      >
                        {String(order.status).replace(/_/g, " ")}
                      </span>
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-2 text-sm">
                    {formatINR(order.total)}
                    <ChevronDown
                      width={16}
                      height={16}
                      className={cn("transition-transform duration-300", open && "rotate-180")}
                    />
                  </span>
                </button>

                {open ? (
                  <>
                    <OrderTracker orderId={order.id} />
                    {["placed", "confirmed"].includes(order.status) ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(order.id)}
                      >
                        Cancel order
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
