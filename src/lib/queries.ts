import { queryOptions } from "@tanstack/react-query";
import { getProductDetail, getStorefront } from "@/lib/catalog.functions";

export const storefrontQueryOptions = queryOptions({
  queryKey: ["storefront"],
  queryFn: () => getStorefront(),
  staleTime: 5 * 60 * 1000,
});

export const productQueryOptions = (slug: string) =>
  queryOptions({
    queryKey: ["product", slug],
    queryFn: () => getProductDetail({ data: { slug } }),
    staleTime: 60 * 1000,
  });