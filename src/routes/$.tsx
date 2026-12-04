import { createFileRoute, Link } from "@tanstack/react-router";

/**
 * Catch-all for unknown paths. A child route (rather than the root's not-found boundary) so the static build's
 * prerendered shell hydrates cleanly: the 404 renders inside the normal layout after hydration.
 */
export const Route = createFileRoute("/$")({
  head: () => ({ meta: [{ title: "Page not found · Governance OS" }, { name: "robots", content: "noindex" }] }),
  component: NotFoundPage,
});

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4" data-testid="not-found">
      <div className="max-w-md text-center">
        <p className="text-6xl font-bold text-foreground">404</p>
        <h1 className="mt-4 text-xl font-semibold text-foreground">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">This page does not exist or has moved. Start from the beginning, or pick a page from the menu.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Go to the start</Link>
          <Link to="/dq-issues" className="inline-flex items-center justify-center rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted">Quality</Link>
        </div>
      </div>
    </div>
  );
}
