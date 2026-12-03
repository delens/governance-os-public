import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import { showProUi } from "@/lib/cloud/plans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authRedirectTo, getSupabase } from "@/lib/cloud/client";
import { isCompleteEmailOtp, verifyEmailOtpCode } from "@/lib/cloud/email-otp";
import {
  friendlyAuthError,
  loadAuthProviders,
  SOCIAL_PROVIDERS,
  type AuthProviders,
  type SocialProvider,
} from "@/lib/cloud/providers";

export const Route = createFileRoute("/signin")({
  head: () => ({ meta: [{ title: "Sign in · Governance OS" }] }),
  component: SignIn,
});

function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<AuthProviders | null>(null);
  const sb = getSupabase();

  useEffect(() => {
    let alive = true;
    void loadAuthProviders().then((p) => { if (alive) setProviders(p); });
    return () => { alive = false; };
  }, []);

  const socialOn = providers ? SOCIAL_PROVIDERS.filter((p) => providers.social[p.id]) : [];
  const nothingAvailable = providers !== null && socialOn.length === 0 && !providers.email;

  const onMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sb) { setError("Sign-in is not configured in this build."); return; }
    setBusy("email");
    const { error: err } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: authRedirectTo("/auth/callback") },
    });
    setBusy(null);
    if (err) setError(friendlyAuthError(err));
    else { setSent(true); setOtp(""); }
  };

  const onOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sb) { setError("Sign-in is not configured in this build."); return; }
    setBusy("otp");
    const result = await verifyEmailOtpCode(sb.auth, email.trim(), otp);
    setBusy(null);
    if (!result.ok) setError(friendlyAuthError(result.error));
    else await navigate({ to: "/overview" });
  };

  const onSocial = async (provider: SocialProvider) => {
    setError(null);
    if (!sb) { setError("Sign-in is not configured in this build."); return; }
    setBusy(provider);
    const { error: err } = await sb.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: authRedirectTo("/auth/callback"),
        ...(provider === "azure" ? { scopes: "email" } : {}),
      },
    });
    if (err) { setBusy(null); setError(friendlyAuthError(err)); }
  };

  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in or create an account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {socialOn.length > 0 ? "There is no password. Continue with an account you already have, or get a sign-in link and a 6-digit code by email." : "There is no password. Enter your work email and we send you a sign-in link and a 6-digit code."} The first time you sign in, your account is created for you.
        </p>
        <div className="mt-4 rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Demo or account?</span>{" "}
          {showProUi()
            ? "Without an account you can explore every page on the made-up demo company. With a free account you save your own workspace with the quick diagnostic and overview; designing the full model is part of Pro. "
            : "Without an account you can explore every page on the made-up demo company. Sign in to save your own workspace. Every page is available either way. "}
          <Link to="/overview" className="underline underline-offset-2">Explore the demo</Link>
        </div>

        {providers === null ? (
          <p className="mt-8 text-sm text-muted-foreground">Loading sign-in options…</p>
        ) : nothingAvailable ? (
          <p role="alert" className="mt-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {providers.reachable
              ? "No sign-in method is switched on for this project yet. Ask the project owner to enable one."
              : "Could not reach the sign-in service. Check your connection and reload the page."}
          </p>
        ) : (
          <div className="mt-8 space-y-3">
            {socialOn.map((p) => (
              <Button key={p.id} type="button" variant="outline" className="w-full" disabled={busy !== null} onClick={() => void onSocial(p.id)}>
                {busy === p.id ? "Opening…" : `Continue with ${p.label}`}
              </Button>
            ))}
            {socialOn.length > 0 && providers.email ? (
              <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground" aria-hidden="true">
                <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
              </div>
            ) : null}
            {providers.email ? (
              sent ? (
                <div className="space-y-4">
                  <p className="rounded-lg border bg-muted/40 p-4 text-sm">
                    Check {email} for a sign-in link. Open it in this same browser — not in a phone mail app or on a different device. You can close this tab after you open it, or enter the 6-digit code from the email below.
                  </p>
                  <form className="space-y-3" onSubmit={(e) => void onOtp(e)}>
                    <Input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="6-digit code"
                      aria-label="6-digit sign-in code"
                    />
                    <Button type="submit" className="w-full" disabled={busy !== null || !isCompleteEmailOtp(otp)}>
                      {busy === "otp" ? "Signing in…" : "Sign in with the code"}
                    </Button>
                  </form>
                  <p className="text-sm">
                    <button
                      type="button"
                      className="underline underline-offset-2"
                      disabled={busy !== null}
                      onClick={() => { setSent(false); setOtp(""); setError(null); }}
                    >
                      Request a new link
                    </button>
                  </p>
                </div>
              ) : (
                <form className="space-y-3" onSubmit={(e) => void onMagic(e)}>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Email" autoComplete="email" />
                  <Button type="submit" className="w-full" disabled={busy !== null}>{busy === "email" ? "Sending…" : "Email me a sign-in link"}</Button>
                </form>
              )
            ) : null}
          </div>
        )}

        {error ? <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

        <p className="mt-6 text-xs text-muted-foreground">
          We store only your account id, your plan and the workspaces you save. See <Link to="/privacy" className="underline-offset-2 hover:underline">Privacy</Link>.
          Or <Link to="/overview" className="underline-offset-2 hover:underline">explore the Halvard demo</Link> without an account.
        </p>
      </div>
    </PublicShell>
  );
}
