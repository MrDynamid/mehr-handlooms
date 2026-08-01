import { createFileRoute } from "@tanstack/react-router";

const STATIC_PATHS = ["/", "/shop", "/about", "/contact", "/size-guide", "/shipping-returns"];

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        let productPaths: string[] = [];
        try {
          const { createPublicClient } = await import("@/lib/supabase-public.server");
          const { data } = await createPublicClient().from("products").select("slug");
          productPaths = (data ?? []).map((row) => `/product/${row.slug}`);
        } catch {
          productPaths = [];
        }

        const urls = [...STATIC_PATHS, ...productPaths]
          .map(
            (path) =>
              `  <url><loc>${origin}${path}</loc><changefreq>weekly</changefreq><priority>${path === "/" ? "1.0" : "0.7"}</priority></url>`,
          )
          .join("\n");

        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
          { headers: { "Content-Type": "application/xml; charset=utf-8" } },
        );
      },
    },
  },
});
