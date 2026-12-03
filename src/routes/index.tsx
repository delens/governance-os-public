import { createFileRoute, Navigate } from "@tanstack/react-router";
import { shouldRedirectHomeToOverview } from "@/lib/cloud/auth-callback";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Governance OS" },
    { name: "description", content: "Open the Halvard Group demo — a pre-filled operating model for a made-up manufacturer. No account needed." },
    { property: "og:title", content: "Governance OS" },
    { property: "og:description", content: "Open the Halvard Group demo — a pre-filled operating model for a made-up manufacturer. No account needed." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: function Home() {
    const browserPath = typeof window !== "undefined" ? window.location.pathname : "/";
    // The static host serves this page's HTML for every path. Do not replace
    // /auth/callback?code=... (or any other route) with the demo overview.
    if (!shouldRedirectHomeToOverview(browserPath)) return null;
    return <Navigate to="/overview" replace />;
  },
});
