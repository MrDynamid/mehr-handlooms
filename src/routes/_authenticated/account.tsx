import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getProfile, saveProfile } from "@/lib/account.functions";
import { claimFirstAdmin, getAdminAccess } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Your account | MEHR" },
      { name: "description", content: "Manage your MEHR profile, orders and wishlist." },
      { property: "og:title", content: "Your account | MEHR" },
      { property: "og:description", content: "Your MEHR profile and order history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Account,
});

function Account() {
  const fetchProfile = useServerFn(getProfile);
  const save = useServerFn(saveProfile);
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      save({ data: { full_name: name || data?.profile?.full_name || "MEHR customer", phone } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Profile updated.");
    },
    onError: () => toast.error("Couldn't save your profile."),
  });

  const { data: access } = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    retry: false,
  });

  const claim = useServerFn(claimFirstAdmin);
  const claimMutation = useMutation({
    mutationFn: () => claim(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-access"] });
      toast.success("You're now the store owner. The admin dashboard is unlocked.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't claim owner access."),
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl">Your account</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {data?.orderCount ?? 0} orders placed with MEHR.
      </p>

      {access?.isAdmin ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <p className="text-sm">You have admin access to the MEHR store.</p>
          <Button asChild variant="outline">
            <Link to="/admin">Open admin dashboard</Link>
          </Button>
        </div>
      ) : access && !access.adminExists ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/50 bg-card p-4">
          <div>
            <p className="text-sm font-medium">This store has no owner yet.</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Claim owner access to manage products, orders, coupons and reviews.
            </p>
          </div>
          <Button onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending}>
            Claim owner access
          </Button>
        </div>
      ) : null}

      <form
        className="mt-8 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            value={name || (data?.profile?.full_name ?? "")}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            value={phone || (data?.profile?.phone ?? "")}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={mutation.isPending}>
          Save changes
        </Button>
      </form>

      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link to="/orders">Your orders</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/wishlist">Your wishlist</Link>
        </Button>
        <Button variant="ghost" onClick={() => supabase.auth.signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
