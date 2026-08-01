import { createFileRoute } from "@tanstack/react-router";
import { Reveal } from "@/components/reveal";

export const Route = createFileRoute("/size-guide")({
  head: () => ({
    meta: [
      { title: "Size guide | MEHR" },
      { name: "description", content: "Find your fit. Blouses and kurtas run true to Indian standard sizing: XS 32, S 34, M 36, L 38, XL 40, XXL 42 inches bust. Sar" },
      { property: "og:title", content: "Size guide | MEHR" },
      { property: "og:description", content: "Find your fit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/size-guide" },
    ],
    links: [{ rel: "canonical", href: "/size-guide" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Reveal>
        <p className="text-eyebrow text-muted-foreground">MEHR</p>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">Size guide</h1>
        <p className="mt-4 font-display text-xl text-muted-foreground">Find your fit.</p>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">Blouses and kurtas run true to Indian standard sizing: XS 32, S 34, M 36, L 38, XL 40, XXL 42 inches bust. Sarees and dupattas are free size. Every product page lists the model's height and the size she wears.</p>
      </Reveal>
    </div>
  );
}
