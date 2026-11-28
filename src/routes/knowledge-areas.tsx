import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/knowledge-areas")({
  beforeLoad: () => {
    throw redirect({ to: "/missions" });
  },
});
