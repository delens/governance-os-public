import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicShell } from "@/components/gov/PublicShell";
import { getSupabase } from "@/lib/cloud/client";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Signing in · Governance OS" }] }),
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Finishing sign-in…");
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setMessage("Cloud sign-in is not configured."); return; }
    let cancelled = false;
    void (async () => {
      const href = window.location.href;
      const { error } = await sb.auth.exchangeCodeForSession(href).catch(async () => {
        const { data, error: sessErr } = await sb.auth.getSession();
        return { data, error: sessErr };
      });
      if (cancelled) return;
      if (error) { setMessage(error.message); return; }
      await navigate({ to: "/overview" });
    })();
    return () => { cancelled = true; };
  }, [navigate]);
  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-3 text-sm text-muted-foreground">{message}</p>
      </div>
    </PublicShell>
  );
}
