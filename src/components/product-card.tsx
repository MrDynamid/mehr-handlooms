import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@/lib/catalog";
import { discountPercent, formatINR } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { StarRating } from "@/components/star-rating";
import { WishlistButton } from "@/components/wishlist-button";
import { cn } from "@/lib/utils";

export function ProductCard({
  product,
  priority = false,
  className,
}: {
  product: Product;
  priority?: boolean;
  className?: string;
}) {
  const { add } = useCart();
  const off = discountPercent(product.price, product.compare_at_price);
  const singleSize = product.sizes.length <= 1;

  return (
    <article className={cn("group relative", className)}>
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        <div className="relative overflow-hidden rounded-lg bg-secondary">
          <img
            src={product.images[0] ?? "/images/hero.jpg"}
            alt={product.name}
            width={1024}
            height={1280}
            loading={priority ? "eager" : "lazy"}
            className="aspect-[4/5] w-full object-cover transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/45 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

          <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {product.badge ? (
              <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] tracking-[0.18em] uppercase text-ink-foreground">
                {product.badge}
              </span>
            ) : null}
            {off ? (
              <span className="rounded-full bg-gradient-gold px-2.5 py-1 text-[10px] font-medium tracking-[0.12em] uppercase text-gold-foreground">
                {off}% off
              </span>
            ) : null}
          </div>

          <div className="absolute right-3 top-3 opacity-0 transition-all duration-500 group-hover:opacity-100 max-sm:opacity-100">
            <WishlistButton slug={product.slug} />
          </div>

          <div className="absolute inset-x-3 bottom-3 translate-y-3 opacity-0 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-hover:opacity-100 max-sm:hidden">
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                if (!singleSize) return;
                add({
                  slug: product.slug,
                  name: product.name,
                  image: product.images[0] ?? "",
                  price: product.price,
                  size: product.sizes[0] ?? "Free Size",
                  color: product.colors[0] ?? "As shown",
                  quantity: 1,
                });
                toast.success(`${product.name} added to bag`);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-card/95 py-2.5 text-xs tracking-[0.14em] uppercase text-foreground backdrop-blur transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <ShoppingBag width={14} height={14} strokeWidth={1.6} />
              {singleSize ? "Quick add" : "Select size"}
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-1">
          <h3 className="font-display text-lg leading-snug">{product.name}</h3>
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <StarRating value={Number(product.rating)} size={12} />
            <span className="truncate">
              {Number(product.rating).toFixed(1)}
              {product.review_count > 0 ? ` · ${product.review_count} reviews` : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
            <span className="text-sm font-medium">{formatINR(product.price)}</span>
            {product.compare_at_price ? (
              <span className="text-xs text-muted-foreground line-through">
                {formatINR(product.compare_at_price)}
              </span>
            ) : null}
          </div>
        </div>
      </Link>
    </article>
  );
}