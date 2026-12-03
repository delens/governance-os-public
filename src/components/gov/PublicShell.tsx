import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useOptionalAuth } from "@/lib/cloud/session";
import { Button } from "@/components/ui/button";

export function PublicShell({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const signedIn = Boolean(auth?.user);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#public-main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex sm:min-h-16 sm:justify-between sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar font-mono text-xs font-bold text-sidebar-accent-foreground">GO</span>
            <span className="text-sm font-semibold">Governance OS</span>
          </Link>
          {/* Phones: the one primary action sits next to the logo, the three links go on the row below. */}
          <Button asChild size="sm" className="h-10 px-3 sm:hidden">
            <Link to="/overview">{signedIn ? "Open workspace" : "Try the demo"}</Link>
          </Button>
          <nav aria-label="Main navigation" className="col-span-2 grid grid-cols-3 items-center gap-1 sm:flex sm:gap-2">
            <Button asChild variant="ghost" size="sm" className="h-10 px-2 sm:h-8 sm:px-3"><Link to="/about">About</Link></Button>
            <Button asChild variant="ghost" size="sm" className="h-10 px-2 sm:h-8 sm:px-3"><Link to="/try">Assess your company</Link></Button>
            {signedIn ? (
              <Button asChild size="sm" className="hidden sm:inline-flex sm:h-8"><Link to="/overview">Open workspace</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="h-10 sm:h-8"><Link to="/signin">Sign in</Link></Button>
                <Button asChild size="sm" className="hidden sm:inline-flex sm:h-8 sm:px-3"><Link to="/overview">Try the demo</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="public-main" tabIndex={-1} className="outline-none">{children}</main>
      <footer className="border-t">
        <div className="mx-auto grid max-w-5xl gap-3 px-4 py-8 text-xs leading-relaxed text-muted-foreground sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-6">
          <p>Governance OS — a working prototype. Not a public launch.</p>
          <div className="flex shrink-0 gap-5">
            <Link to="/about" className="py-2 transition-colors hover:text-foreground underline-offset-2 hover:underline">About</Link>
            <Link to="/privacy" className="py-2 transition-colors hover:text-foreground underline-offset-2 hover:underline">Privacy (draft)</Link>
            <Link to="/terms" className="py-2 transition-colors hover:text-foreground underline-offset-2 hover:underline">Terms (draft)</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
