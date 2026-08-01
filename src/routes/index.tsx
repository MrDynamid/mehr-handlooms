import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Package, RefreshCcw, Scissors, ShieldCheck } from "lucide-react";
import { storefrontQueryOptions } from "@/lib/queries";
import { ProductCard } from "@/components/product-card";
import { RecentlyViewed } from "@/components/recently-viewed";
import { HeroCarousel } from "@/components/hero-carousel";
import { Reveal } from "@/components/reveal";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(storefrontQueryOptions),
  head: () => ({
    meta: [
      { title: "MEHR — Handloom Sarees, Lehengas & Kurta Sets" },
      {
        name: "description",
        content:
          "Shop handwoven Banarasi and Kanjivaram sarees, bridal lehengas, chikankari kurta sets and Anarkalis. Made in India, shipped free over ₹2,999.",
      },
      { property: "og:title", content: "MEHR — Handloom Sarees, Lehengas & Kurta Sets" },
      {
        property: "og:description",
        content: "Shop handwoven Banarasi and Kanjivaram sarees, bridal lehengas, chikankari kurta sets and Anarkalis. Made in India, shipped free over ₹2,999.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/" },
    ],
    links: [
      { rel: "preload", as: "image", href: "/images/hero.jpg", fetchPriority: "high" },
      { rel: "canonical", href: "/" },
    ],
  }),
  component: Home,
  errorComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl">We couldn't load the collection</h1>
      <p className="mt-3 text-sm text-muted-foreground">Please refresh and try again.</p>
    </div>
  ),
  notFoundComponent: () => <div className="py-24 text-center">Not found</div>,
});

const PROMISES = [
  { icon: Scissors, title: "Handmade, not mass made", body: "Small runs by named karigar families." },
  { icon: Package, title: "Free shipping over ₹2,999", body: "Dispatched within 48 hours across India." },
  { icon: RefreshCcw, title: "7-day easy returns", body: "Doesn't drape right? Send it back." },
  { icon: ShieldCheck, title: "Secure checkout", body: "UPI, cards, netbanking and cash on delivery." },
];

function Home() {
  const { data } = useSuspenseQuery(storefrontQueryOptions);
  const secondary = data.banners.slice(1, 3);
  const slides =
    data.banners.length > 0
      ? data.banners
      : [
          {
            id: "fallback",
            image: "/images/hero.jpg",
            eyebrow: "The Wedding Edit",
            title: "Woven for the days you'll never forget",
            subtitle:
              "Handloom silks, zardozi lehengas and heirloom drapes from India's finest karigars.",
            cta_label: "Shop the edit",
            cta_href: "/shop",
          },
        ];
  const featured = data.products.filter((product) => product.featured).slice(0, 8);
  const newIn = [...data.products].reverse().slice(0, 4);

  return (
    <div>
      {/* Hero carousel */}
      <HeroCarousel slides={slides} />

      {/* Promises */}
      <section className="border-y border-border bg-card">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {PROMISES.map((promise, index) => (
            <Reveal
              key={promise.title}
              delay={index * 90}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"
            >
              <promise.icon
                width={20}
                height={20}
                strokeWidth={1.4}
                className="mt-0.5 shrink-0 text-gold"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">{promise.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{promise.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <Reveal className="text-center">
          <p className="text-eyebrow text-muted-foreground">Shop by category</p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl">Six ways to wear India</h2>
        </Reveal>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {data.categories.map((category, index) => (
            <Reveal key={category.slug} delay={index * 70}>
              <Link
                to="/shop"
                search={{ category: category.slug }}
                className="group relative block overflow-hidden rounded-lg"
              >
                <img
                  src={category.image ?? "/images/hero.jpg"}
                  alt={category.name}
                  width={1024}
                  height={1280}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.07] lg:aspect-[3/4]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/10 to-transparent" />
                <div className="absolute inset-x-4 bottom-4 text-ink-foreground">
                  <h3 className="font-display text-xl sm:text-2xl">{category.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-[11px] opacity-85 sm:text-xs">
                    {category.tagline}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-[10px] tracking-[0.2em] uppercase opacity-0 transition-all duration-500 group-hover:opacity-100">
                    Shop now <ArrowRight width={12} height={12} />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Featured rail */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <Reveal className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
          <div className="min-w-0">
            <p className="text-eyebrow text-muted-foreground">Most loved</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">The pieces she came back for</h2>
          </div>
          <Link
            to="/shop"
            className="link-underline shrink-0 pb-1 text-xs tracking-[0.16em] uppercase"
          >
            View all
          </Link>
        </Reveal>

        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
          {featured.map((product, index) => (
            <Reveal key={product.slug} delay={(index % 4) * 80}>
              <ProductCard product={product} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* Editorial */}
      <section className="bg-secondary/60 py-16 lg:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <Reveal className="overflow-hidden rounded-lg">
            <img
              src="/images/editorial-craft.jpg"
              alt="A weaver's hand smoothing gold zari threads on a wooden handloom"
              width={1440}
              height={960}
              loading="lazy"
              className="w-full object-cover transition-transform duration-[1400ms] hover:scale-105"
            />
          </Reveal>
          <Reveal delay={120}>
            <p className="text-eyebrow text-muted-foreground">Our craft</p>
            <h2 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">
              Forty looms. Nine districts. One standard.
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              Every MEHR piece begins on a pit loom or under a karigar's needle — never a machine
              pretending to be one. We buy directly from weaving families in Varanasi, Kanchipuram,
              Chanderi and Bagru, pay above the mandi rate, and put the weaver's name on the label.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-border pt-6">
              {[
                ["40+", "Partner looms"],
                ["640 hrs", "On our bridal lehenga"],
                ["100%", "Real zari"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="font-display text-2xl text-gold-gradient sm:text-3xl">{value}</dt>
                  <dd className="mt-1 text-[11px] tracking-wide text-muted-foreground">{label}</dd>
                </div>
              ))}
            </dl>
            <Button asChild variant="outline" className="mt-8">
              <Link to="/about">Read the full story</Link>
            </Button>
          </Reveal>
        </div>
      </section>

      {/* Secondary banners */}
      <section className="mx-auto grid max-w-7xl gap-4 px-4 py-16 sm:px-6 lg:grid-cols-2">
        {secondary.map((banner, index) => (
          <Reveal key={banner.id} delay={index * 100}>
            <div className="group relative overflow-hidden rounded-lg">
              <img
                src={banner.image ?? "/images/hero.jpg"}
                alt={banner.title}
                width={1024}
                height={1280}
                loading="lazy"
                className="aspect-[16/11] w-full object-cover object-top transition-transform duration-[1200ms] group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-ink/80 via-ink/35 to-transparent" />
              <div className="absolute inset-y-0 left-0 flex max-w-xs flex-col justify-center gap-3 p-6 text-ink-foreground sm:p-8">
                <p className="text-eyebrow opacity-80">{banner.eyebrow}</p>
                <h2 className="font-display text-2xl leading-tight sm:text-3xl">{banner.title}</h2>
                <p className="text-xs opacity-85">{banner.subtitle}</p>
                <Link
                  to="/shop"
                  search={{ category: banner.cta_href?.split("category=")[1] }}
                  className="mt-1 inline-flex w-fit items-center gap-1.5 border-b border-gold pb-0.5 text-[11px] tracking-[0.18em] uppercase"
                >
                  {banner.cta_label} <ArrowRight width={12} height={12} />
                </Link>
              </div>
            </div>
          </Reveal>
        ))}
      </section>

      {/* New in */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <Reveal>
          <p className="text-eyebrow text-muted-foreground">Just arrived</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">New on the rack</h2>
        </Reveal>
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
          {newIn.map((product, index) => (
            <Reveal key={product.slug} delay={(index % 4) * 80}>
              <ProductCard product={product} />
            </Reveal>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <RecentlyViewed title="Pick up where you left off" />
      </div>
    </div>
  );
}
