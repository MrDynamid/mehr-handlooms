import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, IndianRupee, ShoppingBag, TrendingUp, Users } from "lucide-react";
import { getAdminAnalytics } from "@/lib/admin.functions";
import { formatINR } from "@/lib/format";
import { Button } from "@/components/ui/button";

const SLICE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--muted-foreground)",
];

/** Legible in both light and dark themes since it uses design tokens. */
const TOOLTIP_STYLE: React.CSSProperties = {
  fontSize: 12,
  borderRadius: 8,
  background: "var(--popover)",
  border: "1px solid var(--border)",
  color: "var(--popover-foreground)",
  boxShadow: "var(--shadow-soft)",
};
const TOOLTIP_LABEL_STYLE: React.CSSProperties = { color: "var(--popover-foreground)" };
const TOOLTIP_ITEM_STYLE: React.CSSProperties = { color: "var(--popover-foreground)" };

/** Turns any row set into a downloadable CSV without a dependency. */
export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]!);
  const escape = (value: unknown) => {
    const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon width={16} height={16} strokeWidth={1.5} />
        <span className="text-xs tracking-wide uppercase">{label}</span>
      </div>
      <p className="mt-2 font-display text-2xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Panel({
  title,
  isEmpty,
  children,
}: {
  title: string;
  isEmpty?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="text-eyebrow text-muted-foreground">{title}</h3>
      <div className="mt-4 h-[220px]">
        {isEmpty ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
            No data in the last 30 days yet.
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export function AdminOverview({
  orders,
  subscribers,
  products,
}: {
  orders: any[];
  subscribers: any[];
  products: any[];
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: () => getAdminAnalytics(),
    retry: false,
  });

  const daily = useMemo(
    () =>
      (data?.daily ?? []).map((row) => ({
        ...row,
        label: new Date(row.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      })),
    [data],
  );

  const lowStock = products.filter((product) => product.stock <= 5);

  if (isLoading || !data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          icon={IndianRupee}
          label="Revenue · 30 days"
          value={formatINR(data.totals.revenue)}
          hint="Excludes cancelled orders"
        />
        <Metric icon={ShoppingBag} label="Orders · 30 days" value={String(data.totals.orders)} />
        <Metric icon={TrendingUp} label="Average order" value={formatINR(data.totals.aov)} />
        <Metric icon={Users} label="Customers" value={String(data.totals.customers)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Revenue trend" isEmpty={data.totals.orders === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily} margin={{ left: -18, right: 6, top: 6 }}>
              <defs>
                <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={4} tickLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} width={54} />
              <Tooltip
                formatter={(value: number) => formatINR(value)}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={{ stroke: "var(--border)" }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="var(--primary)"
                strokeWidth={2}
                fill="url(#revFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Best sellers by revenue" isEmpty={data.topProducts.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.topProducts} layout="vertical" margin={{ left: 12, right: 12 }}>
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                width={120}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number) => formatINR(value)}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              />
              <Bar
                dataKey="revenue"
                radius={[0, 4, 4, 0]}
                fill="var(--gold)"
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Payment mix" isEmpty={data.paymentMix.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.paymentMix}
                dataKey="value"
                nameKey="name"
                innerRadius={45}
                outerRadius={80}
                paddingAngle={2}
                isAnimationActive={false}
                stroke="var(--card)"
                strokeWidth={2}
              >
                {data.paymentMix.map((entry, index) => (
                  <Cell key={entry.name} fill={SLICE_COLORS[index % SLICE_COLORS.length]} />
                ))}
              </Pie>
              <Legend
                verticalAlign="bottom"
                height={24}
                iconType="circle"
                wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }}
              />
              <Tooltip
                formatter={(value: number, name: string) => [`${value} orders`, name]}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
              />
            </PieChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Orders by status" isEmpty={data.statusBreakdown.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.statusBreakdown} margin={{ left: -22, right: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip
                formatter={(value: number) => [`${value} orders`, "Orders"]}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              />
              <Bar
                dataKey="value"
                radius={[4, 4, 0, 0]}
                fill="var(--primary)"
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-eyebrow text-muted-foreground">Restock soon</h3>
          {lowStock.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Every piece is comfortably in stock.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {lowStock.slice(0, 8).map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3">
                  <span className="truncate">{product.name}</span>
                  <span
                    className={
                      product.stock === 0 ? "text-destructive" : "text-muted-foreground"
                    }
                  >
                    {product.stock === 0 ? "Sold out" : `${product.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-eyebrow text-muted-foreground">Where orders ship</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {data.topCities.length === 0 ? (
              <li className="text-muted-foreground">No orders in the last 30 days.</li>
            ) : (
              data.topCities.map((city) => (
                <li key={city.name} className="flex items-center justify-between gap-3">
                  <span className="truncate">{city.name}</span>
                  <span className="text-muted-foreground">{city.value}</span>
                </li>
              ))
            )}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `mehr-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                  orders.map((order) => ({
                    order_number: order.order_number,
                    date: order.created_at,
                    customer: order.full_name,
                    email: order.email,
                    city: order.city,
                    state: order.state,
                    status: order.status,
                    payment: order.payment_method,
                    total: order.total,
                  })),
                )
              }
            >
              <Download width={14} height={14} /> Orders CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `mehr-subscribers-${new Date().toISOString().slice(0, 10)}.csv`,
                  subscribers.map((row) => ({ email: row.email, joined: row.created_at })),
                )
              }
            >
              <Download width={14} height={14} /> Subscribers CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `mehr-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                  products.map((product) => ({
                    sku: product.slug,
                    name: product.name,
                    category: product.category_slug,
                    price: product.price,
                    stock: product.stock,
                    rating: product.rating,
                  })),
                )
              }
            >
              <Download width={14} height={14} /> Inventory CSV
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
