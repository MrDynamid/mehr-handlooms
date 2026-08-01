import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import {
  checkSignInAllowed,
  clearSignInFailures,
  recordSignInFailure,
} from "@/lib/auth-guard.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordStrength, describePasswordIssue } from "@/components/password-strength";

const emailSchema = z.string().trim().email("Enter a valid email address.").max(255);

/** Supabase auth errors are terse; map the common ones to something human. */
function friendlyAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const message = raw.toLowerCase();
  if (message.includes("invalid login credentials")) {
    return "That email and password don't match. Check them, or reset your password.";
  }
  if (message.includes("email not confirmed")) {
    return "Please confirm your email first — check your inbox for the link.";
  }
  if (message.includes("user already registered") || message.includes("already been registered")) {
    return "An account already exists with this email. Try signing in instead.";
  }
  if (message.includes("password should be at least")) {
    return "Please choose a longer password (at least 8 characters).";
  }
  if (message.includes("pwned") || message.includes("compromised") || message.includes("leaked")) {
    return "That password has appeared in a data breach. Please choose a different one.";
  }
  if (message.includes("rate limit") || message.includes("too many")) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }
  if (message.includes("unsupported provider")) {
    return "Google sign-in isn't available right now. Use your email and password instead.";
  }
  if (message.includes("failed to fetch") || message.includes("network")) {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  return raw || "Something went wrong. Please try again.";
}


export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in | MEHR" },
      { name: "description", content: "Sign in to MEHR to track orders, save your wishlist and check out faster." },
      { property: "og:title", content: "Sign in | MEHR" },
      { property: "og:description", content: "Access your MEHR account, orders and wishlist." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/auth" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "/auth" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch() as { redirect?: string };
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const target = search.redirect?.startsWith("/") && !search.redirect.startsWith("//")
    ? search.redirect
    : "/account";

  function describeCooldown(seconds: number) {
    const minutes = Math.ceil(seconds / 60);
    return minutes <= 1 ? "about a minute" : `about ${minutes} minutes`;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      toast.error(parsedEmail.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    const cleanEmail = parsedEmail.data;

    if (mode === "signup") {
      const issue = describePasswordIssue(password);
      if (issue) {
        toast.error(issue);
        return;
      }
      if (name.trim().length < 2) {
        toast.error("Please tell us your name so we can address your orders.");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setResetSent(true);
        toast.success("If that email has an account, a reset link is on its way.");
        setBusy(false);
        return;
      }

      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: `${window.location.origin}${target}`,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setAwaitingConfirm(true);
          toast.success("Almost there — check your email to confirm your account.");
          setBusy(false);
          return;
        }
        toast.success("Account created. Welcome to MEHR.");
      } else {
        const gate = await checkSignInAllowed({ data: { email: cleanEmail } });
        if (!gate.allowed) {
          setCooldown(gate.retryAfter);
          toast.error(
            `Too many failed attempts. Try again in ${describeCooldown(gate.retryAfter)}.`,
          );
          setBusy(false);
          return;
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          await recordSignInFailure({ data: { email: cleanEmail } });
          if (error.message.toLowerCase().includes("email not confirmed")) {
            setAwaitingConfirm(true);
          }
          throw error;
        }
        await clearSignInFailures({ data: { email: cleanEmail } });
        setCooldown(0);
      }
      navigate({ href: target, replace: true });
    } catch (error) {
      toast.error(friendlyAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error("Enter your email first.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: parsed.data,
        options: { emailRedirectTo: `${window.location.origin}${target}` },
      });
      if (error) throw error;
      toast.success("Confirmation email sent again.");
    } catch (error) {
      toast.error(friendlyAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    try {
      sessionStorage.setItem("mehr:after-auth", target);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw new Error(String(result.error));
      if (result.redirected) return;
      navigate({ href: target });
    } catch (error) {
      toast.error(friendlyAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  const heading =
    mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";
  const blurb =
    mode === "forgot"
      ? "Enter the email you signed up with and we'll send a secure reset link."
      : "Track orders, save pieces you love and check out in seconds.";

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">{heading}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>

      <form className="mt-8 space-y-4" onSubmit={submit}>
        {mode === "signup" ? (
          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input
              id="name"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {mode !== "forgot" ? (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === "signin" ? (
                <button
                  type="button"
                  className="link-underline text-xs text-muted-foreground"
                  onClick={() => {
                    setMode("forgot");
                    setResetSent(false);
                  }}
                >
                  Forgot password?
                </button>
              ) : null}
            </div>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === "signup" ? <PasswordStrength value={password} /> : null}
          </div>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : "Send reset link"}
        </Button>
        {resetSent && mode === "forgot" ? (
          <p className="text-xs text-muted-foreground" role="status">
            Link sent. It expires in an hour — check your spam folder if it doesn't arrive.
          </p>
        ) : null}
        {awaitingConfirm && mode !== "forgot" ? (
          <p className="text-xs text-muted-foreground" role="status">
            Didn't get the confirmation email?{" "}
            <button type="button" className="link-underline" onClick={resendConfirmation}>
              Send it again
            </button>
            .
          </p>
        ) : null}
        {cooldown > 0 && mode === "signin" ? (
          <p className="text-xs text-destructive" role="alert">
            For your security, sign-in is paused for {describeCooldown(cooldown)} after repeated
            failed attempts.
          </p>
        ) : null}
      </form>


      <div className="my-6 flex items-center gap-4 text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={signInWithGoogle}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24z"
          />
          <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1z" />
          <path
            fill="#EA4335"
            d="M12 4.8c1.8 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0A12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"
          />
        </svg>
        Continue with Google
      </Button>

      <button
        type="button"
        className="link-underline mx-auto mt-6 text-xs text-muted-foreground"
        onClick={() => setMode(mode === "signup" ? "signin" : mode === "signin" ? "signup" : "signin")}
      >
        {mode === "signin"
          ? "New here? Create an account"
          : mode === "signup"
            ? "Already have an account? Sign in"
            : "Remembered it? Back to sign in"}
      </button>

    </div>
  );
}
