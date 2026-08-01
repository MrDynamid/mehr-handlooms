import { createFileRoute } from "@tanstack/react-router";
import { Reveal } from "@/components/reveal";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact us | MEHR" },
      { name: "description", content: "We reply within one working day. Write to care@mehr.example or WhatsApp +91 90000 00000, Monday to Saturday, 10am–7pm IST." },
      { property: "og:title", content: "Contact us | MEHR" },
      { property: "og:description", content: "We reply within one working day." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/contact" },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Reveal>
        <p className="text-eyebrow text-muted-foreground">MEHR</p>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">Contact us</h1>
        <p className="mt-4 font-display text-xl text-muted-foreground">We reply within one working day.</p>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">Write to care@mehr.example or WhatsApp +91 90000 00000, Monday to Saturday, 10am–7pm IST.</p>
      </Reveal>
    </div>
  );
}
