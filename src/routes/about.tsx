import { createFileRoute } from "@tanstack/react-router";
import { Reveal } from "@/components/reveal";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "Our craft | MEHR" },
      { name: "description", content: "Forty looms, nine districts, one standard. MEHR works directly with weaving families in Varanasi, Kanchipuram, Chanderi, Lucknow and Bagru. Every piece i" },
      { property: "og:title", content: "Our craft | MEHR" },
      { property: "og:description", content: "Forty looms, nine districts, one standard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/about" },
    ],
    links: [{ rel: "canonical", href: "/about" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Reveal>
        <p className="text-eyebrow text-muted-foreground">MEHR</p>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">Our craft</h1>
        <p className="mt-4 font-display text-xl text-muted-foreground">Forty looms, nine districts, one standard.</p>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">MEHR works directly with weaving families in Varanasi, Kanchipuram, Chanderi, Lucknow and Bagru. Every piece is handwoven or hand-embroidered in small runs, and the weaver's name goes on the label.</p>
      </Reveal>
    </div>
  );
}
