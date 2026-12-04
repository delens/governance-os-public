import { lazy, Suspense, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

const QuickSearchDialog = lazy(() => import("./QuickSearchDialog"));

/** Header button and Ctrl/Cmd+K shortcut: jump to a page, or find a term, system, role, issue or rule by name. The dialog loads on first use. */
export function QuickSearch() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setUsed(true); setOpen((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs text-muted-foreground" aria-label="Search pages and the model" data-testid="quick-search-open" onClick={() => { setUsed(true); setOpen(true); }}>
        <Search className="h-3.5 w-3.5" /><span className="hidden lg:inline">Search</span><kbd className="hidden rounded border bg-muted px-1 font-mono text-[10px] lg:inline">Ctrl K</kbd>
      </Button>
      {used && <Suspense fallback={null}><QuickSearchDialog open={open} setOpen={setOpen} /></Suspense>}
    </>
  );
}
