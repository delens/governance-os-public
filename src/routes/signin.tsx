import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authRedirectTo, getSupabase } from "@/lib/cloud/client";
import { toast } from "sonner";

export const Route = createFileRoute("/signin")({
  head: () => ({ meta: [{ title: "Sign in · Governance OS" }] }),
  component: SignIn,
});

function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const sb = getSupabase();

  const onMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sb) { toast.message("Cloud sign-in is not configured in this build."); return; }
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: authRedirectTo("/auth/callback") },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else setSent(true);
  };

  const onGoogle = async () => {
    if (!sb) { toast.message("Cloud sign-in is not configured in this build."); return; }
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authRedirectTo("/auth/callback") },
    });
    if (error) toast.error(error.message + " — Google sign-in is ready in the app once the provider is enabled.");
  };

  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We send a link to your email. No password to remember. Google is available once it has been connected in the project settings.
        </p>
        {sent ? (
          <p className="mt-8 rounded-lg border bg-muted/40 p-4 text-sm">Check {email} for a sign-in link. You can close this tab after you open it.</p>
        ) : (
          <form className="mt-8 space-y-3" onSubmit={(e) => void onMagic(e)}>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Email" />
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Email me a link"}</Button>
            <Button type="button" variant="outline" className="w-full" onClick={() => void onGoogle()}>Continue with Google</Button>
          </form>
        )}
        <p className="mt-6 text-xs text-muted-foreground">
          Or <Link to="/overview" className="underline-offset-2 hover:underline">explore the Halvard demo</Link> without an account. After you sign in we will offer to save the local model as a workspace.
        </p>
        <button type="button" className="sr-only" onClick={() => void navigate({ to: "/overview" })}>Continue</button>
      </div>
    </PublicShell>
  );
}
