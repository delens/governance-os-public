import { createFileRoute, Navigate } from "@tanstack/react-router";
import { shouldRedirectHomeToOverview } from "@/lib/cloud/auth-callback";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Governance OS · Your data governance operating model, designed and tested" },
    { name: "description", content: "Decide who owns your data, check that it works and show the board where things stand. Open a filled-in demo, or assess your own company. No account needed." },
    { property: "og:title", content: "Governance OS · Your data governance operating model, designed and tested" },
    { property: "og:site_name", content: "Governance OS" },
    { property: "og:url", content: "https://governance-os.onrender.com/" },
    { property: "og:description", content: "Decide who owns your data, check that it works and show the board where things stand. Open a filled-in demo, or assess your own company. No account needed." },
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
