import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import {
  captureInboundAuthUrl,
  completeInboundAuthOnce,
} from "@/lib/cloud/auth-callback";
import { getSupabase } from "@/lib/cloud/client";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Signing in · Governance OS" }] }),
  component: AuthCallback,
});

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
      const href = captureInboundAuthUrl() ?? window.location.href;
      const result = await completeInboundAuthOnce(sb.auth, href);
      if (cancelled) return;
      if (!result.ok) {
        fail(result.message);
        return;
      }
      if (result.skipped) {
        fail("No sign-in was found in this link. Please request a new one.");
        return;
      }
      await navigate({ to: "/overview" });
    })();
    return () => { cancelled = true; };
  }, [navigate]);
  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Finishing sign-in</h1>
        <p role={failed ? "alert" : "status"} className="mt-3 text-sm text-muted-foreground">{message}</p>
        {failed ? (
          <p className="mt-4 text-sm">
            <Link to="/signin" className="underline underline-offset-2">Request a new sign-in link</Link>
          </p>
        ) : null}
      </div>
    </PublicShell>
  );
}
