import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import { getSupabase } from "@/lib/cloud/client";
import { friendlyAuthError } from "@/lib/cloud/providers";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Signing in · Governance OS" }] }),
  component: AuthCallback,
});

function readUrlError(): string | null {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const desc = q.get("error_description") ?? h.get("error_description");
  const code = q.get("error_code") ?? h.get("error_code") ?? q.get("error") ?? h.get("error");
  if (!desc && !code) return null;
  if (code === "otp_expired") return "This sign-in link has expired or was already used. Request a new one.";
  return friendlyAuthError({ message: desc?.replace(/\+/g, " ") ?? undefined, code: code ?? undefined });
}

function AuthCallback() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Finishing sign-in…");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sb = getSupabase();
    const fail = (text: string) => { setFailed(true); setMessage(text); };
    if (!sb) { fail("Sign-in is not configured in this build."); return; }
    let cancelled = false;
    void (async () => {
      const urlError = readUrlError();
      if (urlError) { fail(urlError); return; }
      // The client reads ?code= by itself on load (detectSessionInUrl). Wait for that first
      // so we never spend the one-time code twice.
      let { data } = await sb.auth.getSession();
      if (!data.session && new URLSearchParams(window.location.search).has("code")) {
        const { error } = await sb.auth.exchangeCodeForSession(window.location.href);
        if (error) {
          ({ data } = await sb.auth.getSession());
          if (!data.session) {
            if (!cancelled) {
              fail(/code verifier|flow state/i.test(error.message)
                ? "Open the sign-in link in the same browser where you asked for it, or request a new one."
                : friendlyAuthError(error));
            }
            return;
          }
        } else {
          ({ data } = await sb.auth.getSession());
        }
      }
      if (cancelled) return;
      if (!data.session) { fail("No sign-in was found in this link. Please request a new one."); return; }
      await navigate({ to: "/overview" });
    })();
    return () => { cancelled = true; };
  }, [navigate]);
  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p role={failed ? "alert" : "status"} className="mt-3 text-sm text-muted-foreground">{message}</p>
        {failed ? <p className="mt-4 text-sm"><Link to="/signin" className="underline underline-offset-2">Back to sign in</Link></p> : null}
      </div>
    </PublicShell>
  );
}
