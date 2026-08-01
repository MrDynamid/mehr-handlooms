import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronDown,
  ImagePlus,
  Minus,
  Package,
  Plus,
  RefreshCcw,
  ShieldCheck,
  ShoppingBag,
  ThumbsUp,
} from "lucide-react";
import { toast } from "sonner";
import { productQueryOptions } from "@/lib/queries";
import { submitReview } from "@/lib/account.functions";
import { getMyReviewVotes, toggleReviewHelpful } from "@/lib/reviews.functions";
import { pushRecentlyViewed } from "@/lib/recently-viewed";
import { supabase } from "@/integrations/supabase/client";
import { discountPercent, formatINR } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/hooks/use-auth";
import { ProductCard } from "@/components/product-card";
import { RecentlyViewed } from "@/components/recently-viewed";
import { Reveal } from "@/components/reveal";
import { StarRating } from "@/components/star-rating";
import { WishlistButton } from "@/components/wishlist-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(productQueryOptions(params.slug));
    if (!data) throw notFound();
    return data;
  },
  head: ({ params, loaderData }) => {
    const product = loaderData?.product;
    const title = product ? `${product.name} | MEHR` : "Product | MEHR";
    const description = product
      ? product.description.slice(0, 155)
      : "Handloom Indian womenswear from MEHR.";
    const image = product?.images?.[0];
    const absolute = image?.startsWith("http") ? image : undefined;
    const canonicalUrl = `https://mehr-handlooms.vercel.app/product/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(absolute
          ? [
              { property: "og:image", content: absolute },
              { name: "twitter:image", content: absolute },
            ]
          : []),
        { property: "og:url", content: canonicalUrl },
      ],
      links: [{ rel: "canonical", href: canonicalUrl }],
      scripts: product
        ? [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Product",
                name: product.name,
                description,
                image: product.images,
                brand: { "@type": "Brand", name: "MEHR" },
                offers: {
                  "@type": "Offer",
                  url: canonicalUrl,
                  price: product.price,
                  priceCurrency: "INR",
                  itemCondition: "https://schema.org/NewCondition",
                  availability:
                    product.stock > 0
                      ? "https://schema.org/InStock"
                      : "https://schema.org/OutOfStock",
                },
                ...(product.review_count
                  ? {
                      aggregateRating: {
                        "@type": "AggregateRating",
                        ratingValue: product.rating,
                        reviewCount: product.review_count,
                      },
                    }
                  : {}),
              }),
            },
          ]
        : [],
    };
  },
  component: ProductPage,
  errorComponent: () => (
    <div className="px-4 py-24 text-center">
      <h1 className="font-display text-3xl">Couldn't load this piece</h1>
    </div>
  ),
  notFoundComponent: () => (
    <div className="px-4 py-24 text-center">
      <h1 className="font-display text-3xl">This piece has sold out of our archive</h1>
      <Button asChild className="mt-6">
        <Link to="/shop">Back to the collection</Link>
      </Button>
    </div>
  ),
});

function ProductPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(productQueryOptions(slug));
  const { add } = useCart();
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const review = useServerFn(submitReview);

  const product = data!.product;
  const [activeImage, setActiveImage] = useState(0);
  const [size, setSize] = useState(product.sizes[0] ?? "Free Size");
  const [color, setColor] = useState(product.colors[0] ?? "As shown");
  const [quantity, setQuantity] = useState(1);
  const [rating, setRating] = useState(5);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewPhoto, setReviewPhoto] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    pushRecentlyViewed(product.slug);
  }, [product.slug]);

  const { data: myVotes } = useQuery({
    queryKey: ["review-votes"],
    queryFn: () => getMyReviewVotes(),
    enabled: isAuthenticated,
    retry: false,
  });
  const votedIds = new Set(myVotes?.reviewIds ?? []);

  const vote = useServerFn(toggleReviewHelpful);
  const voteMutation = useMutation({
    mutationFn: (reviewId: string) => vote({ data: { review_id: reviewId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["review-votes"] });
      queryClient.invalidateQueries({ queryKey: ["product", slug] });
    },
    onError: () => toast.error("Couldn't register your vote."),
  });

  const off = discountPercent(product.price, product.compare_at_price);
  const inStock = product.stock > 0;

  const breakdown = useMemo(() => {
    const counts = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: data!.reviews.filter((entry) => entry.rating === star).length,
    }));
    const total = data!.reviews.length || 1;
    return counts.map((entry) => ({ ...entry, percent: Math.round((entry.count / total) * 100) }));
  }, [data]);

  const reviewMutation = useMutation({
    mutationFn: async () => {
      let imagePath: string | undefined;
      if (reviewPhoto) {
        setUploading(true);
        const { data: session } = await supabase.auth.getUser();
        const userId = session.user?.id;
        const extension = reviewPhoto.name.split(".").pop()?.toLowerCase() ?? "jpg";
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage
          .from("review-photos")
          .upload(path, reviewPhoto, { contentType: reviewPhoto.type, upsert: false });
        setUploading(false);
        if (error) throw error;
        imagePath = path;
      }
      return review({
        data: {
          product_slug: product.slug,
          rating,
          body: reviewBody,
          author_name: user?.email?.split("@")[0] ?? "MEHR customer",
          ...(imagePath ? { image_path: imagePath } : {}),
        },
      });
    },
    onSuccess: () => {
      setReviewBody("");
      setReviewPhoto(null);
      queryClient.invalidateQueries({ queryKey: ["product", slug] });
      toast.success("Thank you — your review is in review and will appear shortly.");
    },
    onError: () => {
      setUploading(false);
      toast.error("Couldn't post your review right now.");
    },
  });

  function addToBag() {
    add({
      slug: product.slug,
      name: product.name,
      image: product.images[0] ?? "",
      price: product.price,
      size,
      color,
      quantity,
    });
    toast.success(`${product.name} added to your bag`);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link to="/" className="link-underline">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link to="/shop" search={{ category: product.category_slug }} className="link-underline">
          {product.category_slug.replace(/-/g, " ")}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
        {/* Gallery */}
        <div className="grid gap-3 sm:grid-cols-[72px_minmax(0,1fr)]">
          <div className="order-2 flex gap-3 overflow-x-auto sm:order-1 sm:flex-col sm:overflow-visible">
            {product.images.map((image, index) => (
              <button
                key={image}
                type="button"
                onClick={() => setActiveImage(index)}
                aria-label={`View image ${index + 1}`}
                className={cn(
                  "shrink-0 overflow-hidden rounded-md border transition-all duration-300",
                  activeImage === index ? "border-primary" : "border-border hover:border-gold",
                )}
              >
                <img
                  src={image}
                  alt=""
                  width={200}
                  height={250}
                  loading="lazy"
                  className="h-20 w-16 object-cover sm:h-[88px] sm:w-[72px]"
                />
              </button>
            ))}
          </div>
          <div className="order-1 overflow-hidden rounded-lg bg-secondary sm:order-2">
            <img
              key={activeImage}
              src={product.images[activeImage] ?? product.images[0] ?? "/images/hero.jpg"}
              alt={product.name}
              width={1024}
              height={1280}
              className="aspect-[4/5] w-full animate-fade-in object-cover"
            />
          </div>
        </div>

        {/* Buy box */}
        <div className="lg:pt-4">
          {product.badge ? (
            <p className="text-eyebrow text-gold">{product.badge}</p>
          ) : null}
          <h1 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">{product.name}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <StarRating value={Number(product.rating)} size={14} />
            <span>
              {Number(product.rating).toFixed(1)} · {product.review_count} reviews
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            <span className="font-display text-3xl">{formatINR(product.price)}</span>
            {product.compare_at_price ? (
              <>
                <span className="text-muted-foreground line-through">
                  {formatINR(product.compare_at_price)}
                </span>
                <span className="rounded-full bg-gradient-gold px-2.5 py-1 text-[11px] uppercase tracking-wide text-gold-foreground">
                  {off}% off
                </span>
              </>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Inclusive of all taxes</p>

          <p className="mt-6 text-sm leading-relaxed text-muted-foreground">{product.description}</p>

          {/* Colour */}
          {product.colors.length > 1 ? (
            <div className="mt-7">
              <p className="text-eyebrow text-muted-foreground">Colour</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {product.colors.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setColor(option)}
                    className={cn(
                      "rounded-md border px-3.5 py-2 text-xs transition-all duration-300",
                      color === option
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-gold",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Size */}
          <div className="mt-6">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="text-eyebrow text-muted-foreground">Size</p>
              <Link to="/size-guide" className="link-underline shrink-0 text-xs">
                Size guide
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.sizes.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSize(option)}
                  className={cn(
                    "min-w-12 rounded-md border px-3.5 py-2 text-xs transition-all duration-300",
                    size === option
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-gold",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity + add */}
          <div className="mt-7 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div className="flex h-12 w-fit items-center rounded-md border border-border">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                className="px-3 py-3 transition-colors hover:text-primary"
              >
                <Minus width={14} height={14} />
              </button>
              <span className="w-8 text-center text-sm">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((value) => Math.min(10, value + 1))}
                className="px-3 py-3 transition-colors hover:text-primary"
              >
                <Plus width={14} height={14} />
              </button>
            </div>
            <Button size="lg" className="h-12" disabled={!inStock} onClick={addToBag}>
              <ShoppingBag width={16} height={16} className="mr-2" />
              {inStock ? "Add to bag" : "Sold out"}
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-3">
            <WishlistButton slug={product.slug} label className="h-11 px-4" />
            <Button asChild variant="outline" size="lg" className="h-11">
              <Link to="/checkout">Buy it now</Link>
            </Button>
          </div>

          {inStock && product.stock <= 4 ? (
            <p className="mt-4 text-xs text-primary">
              Only {product.stock} left — each piece is handwoven, so restocks take weeks.
            </p>
          ) : null}

          <Separator className="my-8" />

          <ul className="grid gap-3 text-sm sm:grid-cols-3">
            {[
              { icon: Package, label: "Free shipping over ₹2,999" },
              { icon: RefreshCcw, label: "7-day easy returns" },
              { icon: ShieldCheck, label: "Authentic handloom" },
            ].map((item) => (
              <li key={item.label} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                <item.icon width={16} height={16} strokeWidth={1.4} className="mt-0.5 shrink-0 text-gold" />
                <span className="min-w-0 text-xs text-muted-foreground">{item.label}</span>
              </li>
            ))}
          </ul>

          <Accordion type="single" collapsible className="mt-8">
            <AccordionItem value="details">
              <AccordionTrigger className="text-sm">Fabric & details</AccordionTrigger>
              <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                <p>Fabric: {product.fabric ?? "Handloom textile"}</p>
                {product.details ? <p>{product.details}</p> : null}
                <p>{product.care ?? "Dry clean only. Store wrapped in muslin, away from light."}</p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="shipping">
              <AccordionTrigger className="text-sm">Shipping & returns</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                Dispatched within 48 hours. Delivered in 3–6 working days across India. Free over
                ₹2,999, otherwise ₹149. Returns accepted within 7 days of delivery on unworn pieces
                with tags intact.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-16 border-t border-border pt-12">
        <Reveal>
          <h2 className="font-display text-3xl">Reviews</h2>
        </Reveal>

        <div className="mt-8 grid gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div>
            <p className="font-display text-5xl">{Number(product.rating).toFixed(1)}</p>
            <StarRating value={Number(product.rating)} size={16} className="mt-2" />
            <p className="mt-2 text-xs text-muted-foreground">
              Based on {product.review_count} reviews
            </p>
            <ul className="mt-5 space-y-2">
              {breakdown.map((row) => (
                <li key={row.star} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                  <span className="w-6 shrink-0 text-muted-foreground">{row.star}★</span>
                  <span className="h-1.5 min-w-0 overflow-hidden rounded-full bg-secondary">
                    <span
                      className="block h-full rounded-full bg-gradient-gold transition-all duration-700"
                      style={{ width: `${row.percent}%` }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-right text-muted-foreground">{row.count}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            {data!.reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No written reviews yet — be the first to share how it draped.
              </p>
            ) : (
              <ul className="space-y-6">
                {data!.reviews.map((entry) => (
                  <li key={entry.id} className="border-b border-border pb-6 last:border-0">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{entry.author_name}</p>
                        <StarRating value={entry.rating} size={12} className="mt-1" />
                      </div>
                      {entry.verified ? (
                        <span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                          Verified
                        </span>
                      ) : null}
                    </div>
                    {entry.title ? <p className="mt-3 text-sm font-medium">{entry.title}</p> : null}
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{entry.body}</p>
                    {entry.image_url ? (
                      <img
                        src={entry.image_url}
                        alt={`Photo shared by ${entry.author_name} of ${product.name}`}
                        loading="lazy"
                        decoding="async"
                        width={160}
                        height={200}
                        className="mt-3 h-40 w-32 rounded-md object-cover"
                      />
                    ) : null}
                    <button
                      type="button"
                      disabled={!isAuthenticated || voteMutation.isPending}
                      onClick={() => {
                        if (!isAuthenticated) {
                          toast.error("Sign in to mark reviews helpful.");
                          return;
                        }
                        voteMutation.mutate(entry.id);
                      }}
                      className={cn(
                        "mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                        votedIds.has(entry.id)
                          ? "border-gold bg-gold/10 text-foreground"
                          : "border-border text-muted-foreground hover:border-gold",
                      )}
                      aria-pressed={votedIds.has(entry.id)}
                    >
                      <ThumbsUp width={12} height={12} strokeWidth={1.5} />
                      Helpful ({entry.helpful_count})
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-8 rounded-lg border border-border bg-card p-5">
              <h3 className="font-display text-xl">Write a review</h3>
              {isAuthenticated ? (
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    reviewMutation.mutate();
                  }}
                >
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${star} star`}
                        onClick={() => setRating(star)}
                        className={cn(
                          "text-lg transition-transform duration-200 hover:scale-125",
                          star <= rating ? "text-gold" : "text-muted-foreground",
                        )}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <Textarea
                    required
                    minLength={4}
                    value={reviewBody}
                    onChange={(event) => setReviewBody(event.target.value)}
                    placeholder="How was the fabric, the fit, the fall?"
                    rows={4}
                  />
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground">
                    <ImagePlus width={14} height={14} strokeWidth={1.5} />
                    {reviewPhoto ? reviewPhoto.name : "Add a photo (optional)"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        if (file && file.size > 5 * 1024 * 1024) {
                          toast.error("Please choose a photo under 5 MB.");
                          return;
                        }
                        setReviewPhoto(file);
                      }}
                    />
                  </label>
                  <Button type="submit" disabled={reviewMutation.isPending}>
                    {uploading ? "Uploading photo…" : "Post review"}
                  </Button>
                </form>
              ) : (
                <div className="mt-4">
                  <p className="text-sm text-muted-foreground">
                    Sign in to review this piece — we only publish reviews from real accounts.
                  </p>
                  <Button asChild className="mt-4">
                    <Link to="/auth" search={{ redirect: `/product/${product.slug}` }}>
                      Sign in to review
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Related */}
      {data!.related.length > 0 ? (
        <section className="mt-16 border-t border-border pt-12">
          <Reveal>
            <h2 className="font-display text-3xl">You may also love</h2>
          </Reveal>
          <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
            {data!.related.map((item, index) => (
              <Reveal key={item.slug} delay={(index % 4) * 80}>
                <ProductCard product={item} />
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}

      <RecentlyViewed excludeSlug={product.slug} />
    </div>
  );
}
