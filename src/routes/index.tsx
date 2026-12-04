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
    // Preview image for links to the home page only (the root deliberately sets none).
    { property: "og:image", content: "https://governance-os.onrender.com/og-image.png" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: "Governance OS: your data governance operating model, tested." },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: "https://governance-os.onrender.com/og-image.png" },
  ] }),
  component: function Home() {
    const browserPath = typeof window !== "undefined" ? window.location.pathname : "/";
    // The static host serves this page's HTML for every path. Do not replace
    // /auth/callback?code=... (or any other route) with the demo overview.
    if (!shouldRedirectHomeToOverview(browserPath)) return null;
    return <Navigate to="/overview" replace />;
  },
});
