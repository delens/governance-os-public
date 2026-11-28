import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useOptionalAuth } from "@/lib/cloud/session";
import { Button } from "@/components/ui/button";

export function PublicShell({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const signedIn = Boolean(auth?.user);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-[#0B1730] font-mono text-xs font-bold text-white">GO</span>
            <span className="text-sm font-semibold">Governance OS</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/try">Free diagnostic</Link></Button>
            {signedIn ? (
              <Button asChild size="sm"><Link to="/overview">Open workspace</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm"><Link to="/signin">Sign in</Link></Button>
                <Button asChild size="sm"><Link to="/overview">Try the demo</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground">
          <p>Governance OS — a working prototype. Not a public launch.</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="underline-offset-2 hover:underline">Privacy (draft)</Link>
            <Link to="/terms" className="underline-offset-2 hover:underline">Terms (draft)</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
