import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWishlist } from "@/lib/account.functions";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import type { Product } from "@/lib/catalog";

export const Route = createFileRoute("/_authenticated/wishlist")({
  head: () => ({
    meta: [
      { title: "Your wishlist | MEHR" },
      { name: "description", content: "The handloom pieces you've saved at MEHR." },
      { property: "og:title", content: "Your wishlist | MEHR" },
      { property: "og:description", content: "Saved sarees, lehengas and kurta sets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Wishlist,
});

function Wishlist() {
  const fetchWishlist = useServerFn(getWishlist);
  const { data, isPending } = useQuery({ queryKey: ["wishlist"], queryFn: () => fetchWishlist() });
  const products = (data ?? [])
    .map((row) => row.products as Product | null)
    .filter((product): product is Product => Boolean(product));

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl">Your wishlist</h1>
      {isPending ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      ) : products.length === 0 ? (
        <div className="mt-8">
          <p className="text-sm text-muted-foreground">Nothing saved yet.</p>
          <Button asChild className="mt-6">
            <Link to="/shop">Find something you love</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
