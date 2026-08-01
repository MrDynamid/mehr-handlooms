import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";
import { z } from "zod";
import { storefrontQueryOptions } from "@/lib/queries";
import { ALL_SIZES, PRICE_BANDS, SORT_OPTIONS, type Product } from "@/lib/catalog";
import { ProductCard } from "@/components/product-card";
import { Reveal } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const searchSchema = z.object({
  category: z.string().optional(),
  q: z.string().optional(),
  sort: z.enum(["featured", "new", "price-asc", "price-desc", "rating"]).optional(),
  price: z.string().optional(),
  size: z.string().optional(),
});

type ShopSearch = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/shop")({
  validateSearch: searchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(storefrontQueryOptions),
  head: () => ({
    meta: [
      { title: "Shop Handloom Womenswear | MEHR" },
      {
        name: "description",
        content:
          "Browse every MEHR piece — Banarasi and Kanjivaram sarees, bridal lehengas, Anarkalis, chikankari kurta sets and zari dupattas.",
      },
      { property: "og:title", content: "Shop Handloom Womenswear | MEHR" },
      {
        property: "og:description",
        content: "Filter by category, size and price across our full handloom collection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/shop" },
    ],
    links: [{ rel: "canonical", href: "/shop" }],
  }),
  component: Shop,
  errorComponent: () => (
    <div className="px-4 py-24 text-center">
      <h1 className="font-display text-3xl">Couldn't load the collection</h1>
    </div>
  ),
  notFoundComponent: () => <div className="py-24 text-center">Not found</div>,
});

function sortProducts(products: Product[], sort: string | undefined) {
  const list = [...products];
  switch (sort) {
    case "price-asc":
      return list.sort((a, b) => a.price - b.price);
    case "price-desc":
      return list.sort((a, b) => b.price - a.price);
    case "rating":
      return list.sort((a, b) => Number(b.rating) - Number(a.rating));
    case "new":
      return list.reverse();
    default:
      return list.sort((a, b) => Number(b.featured) - Number(a.featured));
  }
}

function Shop() {
  const { data } = useSuspenseQuery(storefrontQueryOptions);
  const search = Route.useSearch() as ShopSearch;
  const navigate = useNavigate({ from: Route.fullPath });
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeCategory = data.categories.find((category) => category.slug === search.category);
  const priceBands = (search.price ?? "").split(",").filter(Boolean);
  const sizes = (search.size ?? "").split(",").filter(Boolean);

  const products = useMemo(() => {
    const term = (search.q ?? "").trim().toLowerCase();
    let list = data.products.filter((product) => {
      if (search.category && product.category_slug !== search.category) return false;
      if (
        term &&
        ![product.name, product.description, product.fabric ?? "", product.category_slug]
          .join(" ")
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      if (sizes.length && !product.sizes.some((size) => sizes.includes(size))) return false;
      if (priceBands.length) {
        const matches = priceBands.some((value) => {
          const band = PRICE_BANDS.find((entry) => entry.value === value);
          return band ? product.price >= band.min && product.price <= band.max : false;
        });
        if (!matches) return false;
      }
      return true;
    });
    list = sortProducts(list, search.sort);
    return list;
  }, [data.products, search.category, search.q, search.sort, search.price, search.size]);

  function toggleValue(key: "price" | "size", value: string) {
    const current = (search[key] ?? "").split(",").filter(Boolean);
    const next = current.includes(value)
      ? current.filter((entry) => entry !== value)
      : [...current, value];
    navigate({
      search: (previous: ShopSearch) => ({ ...previous, [key]: next.length ? next.join(",") : undefined }),
    });
  }

  const hasFilters = Boolean(search.category || search.price || search.size || search.q);

  const filterPanel = (
    <div className="space-y-8">
      <div>
        <h2 className="text-eyebrow text-muted-foreground">Category</h2>
        <ul className="mt-3 space-y-1.5 text-sm">
          <li>
            <button
              type="button"
              onClick={() => navigate({ search: (p: ShopSearch) => ({ ...p, category: undefined }) })}
              className={`link-underline ${search.category ? "text-muted-foreground" : "text-primary"}`}
            >
              All pieces
            </button>
          </li>
          {data.categories.map((category) => (
            <li key={category.slug}>
              <button
                type="button"
                onClick={() => navigate({ search: (p: ShopSearch) => ({ ...p, category: category.slug }) })}
                className={`link-underline ${
                  search.category === category.slug ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {category.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="text-eyebrow text-muted-foreground">Price</h2>
        <ul className="mt-3 space-y-2.5">
          {PRICE_BANDS.map((band) => (
            <li key={band.value} className="flex items-center gap-2.5">
              <Checkbox
                id={`price-${band.value}`}
                checked={priceBands.includes(band.value)}
                onCheckedChange={() => toggleValue("price", band.value)}
              />
              <label htmlFor={`price-${band.value}`} className="cursor-pointer text-sm">
                {band.label}
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="text-eyebrow text-muted-foreground">Size</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ALL_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => toggleValue("size", size)}
              className={`rounded-md border px-3 py-1.5 text-xs transition-all duration-300 ${
                sizes.includes(size)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:border-gold"
              }`}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {hasFilters ? (
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => navigate({ search: {} })}
        >
          <X width={14} height={14} className="mr-1.5" /> Clear all filters
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link to="/" className="link-underline">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">{activeCategory?.name ?? "Shop all"}</span>
      </nav>

      <header className="mt-4">
        <h1 className="font-display text-4xl sm:text-5xl">{activeCategory?.name ?? "The collection"}</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          {search.q
            ? `Results for “${search.q}”`
            : (activeCategory?.tagline ?? "Every drape, kurta and lehenga we make, in one place.")}
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <aside className="hidden lg:block">{filterPanel}</aside>

        <div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border pb-4">
            <p className="truncate text-xs text-muted-foreground">
              {products.length} {products.length === 1 ? "piece" : "pieces"}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="lg:hidden">
                    <SlidersHorizontal width={14} height={14} className="mr-1.5" /> Filters
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[86vw] max-w-sm overflow-y-auto">
                  <SheetTitle className="font-display text-2xl">Filters</SheetTitle>
                  <div className="mt-6">{filterPanel}</div>
                </SheetContent>
              </Sheet>

              <Select
                value={search.sort ?? "featured"}
                onValueChange={(value) =>
                  navigate({
                    search: (p: ShopSearch) => ({ ...p, sort: value as z.infer<typeof searchSchema>["sort"] }),
                  })
                }
              >
                <SelectTrigger className="h-9 w-[150px] text-xs sm:w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="py-24 text-center">
              <h2 className="font-display text-2xl">Nothing matches just yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Try loosening a filter or search a different weave.
              </p>
              <Button className="mt-6" onClick={() => navigate({ search: {} })}>
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 xl:grid-cols-3">
              {products.map((product, index) => (
                <Reveal key={product.slug} delay={(index % 3) * 70}>
                  <ProductCard product={product} priority={index < 3} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}