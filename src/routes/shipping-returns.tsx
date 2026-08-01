import { createFileRoute } from "@tanstack/react-router";
import { Reveal } from "@/components/reveal";

export const Route = createFileRoute("/shipping-returns")({
  head: () => ({
    meta: [
      { title: "Shipping & returns | MEHR" },
      { name: "description", content: "Simple, honest logistics. Orders are dispatched within 48 hours and delivered in 3–6 working days across India. Shipping is free above ₹" },
      { property: "og:title", content: "Shipping & returns | MEHR" },
      { property: "og:description", content: "Simple, honest logistics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/shipping-returns" },
    ],
    links: [{ rel: "canonical", href: "/shipping-returns" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Reveal>
        <p className="text-eyebrow text-muted-foreground">MEHR</p>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">Shipping & returns</h1>
        <p className="mt-4 font-display text-xl text-muted-foreground">Simple, honest logistics.</p>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">Orders are dispatched within 48 hours and delivered in 3–6 working days across India. Shipping is free above ₹2,999, otherwise ₹149. Returns are accepted within 7 days of delivery on unworn pieces with tags intact; refunds reach you within 5 working days.</p>
      </Reveal>
    </div>
  );
}
