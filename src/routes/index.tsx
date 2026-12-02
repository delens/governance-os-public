import { createFileRoute, Navigate } from "@tanstack/react-router";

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
    return <Navigate to="/overview" replace />;
  },
});
