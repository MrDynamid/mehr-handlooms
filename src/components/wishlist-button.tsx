import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { getWishlistSlugs, toggleWishlist } from "@/lib/account.functions";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export function useWishlistSlugs() {
  const { isAuthenticated } = useAuth();
  const fetchSlugs = useServerFn(getWishlistSlugs);
  return useQuery({
    queryKey: ["wishlist-slugs"],
    queryFn: () => fetchSlugs(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}

export function WishlistButton({
  slug,
  className,
  label = false,
}: {
  slug: string;
  className?: string;
  label?: boolean;
}) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: slugs } = useWishlistSlugs();
  const toggle = useServerFn(toggleWishlist);
  const saved = Boolean(slugs?.includes(slug));

  const mutation = useMutation({
    mutationFn: () => toggle({ data: { slug } }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["wishlist-slugs"] });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      toast.success(result.saved ? "Saved to your wishlist" : "Removed from wishlist");
    },
    onError: () => toast.error("Couldn't update your wishlist."),
  });

  return (
    <button
      type="button"
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      aria-pressed={saved}
      disabled={mutation.isPending}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isAuthenticated) {
          toast.info("Sign in to save pieces you love.");
          navigate({ to: "/auth", search: { redirect: `/product/${slug}` } });
          return;
        }
        mutation.mutate();
      }}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-2 text-xs backdrop-blur transition-all duration-300 hover:border-gold hover:text-primary disabled:opacity-60",
        className,
      )}
    >
      <Heart
        width={15}
        height={15}
        strokeWidth={1.6}
        className={cn("transition-all duration-300", saved && "fill-primary text-primary scale-110")}
      />
      {label ? <span>{saved ? "Saved" : "Save"}</span> : null}
    </button>
  );
}