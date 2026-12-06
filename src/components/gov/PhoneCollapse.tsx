import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * On a phone, a long section starts folded behind one line so the page stays short; on a wider screen it is always shown.
 * `forceOpen` keeps it open when the visitor arrived through a link to something inside it (a filter or a #anchor).
 */
export function PhoneCollapse({ id, label, summary, forceOpen = false, alert = false, children }: { id: string; label: string; summary?: string | undefined; forceOpen?: boolean; alert?: boolean; children: ReactNode }) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(() => forceOpen || (typeof window !== "undefined" && window.location.hash === `#${id}`));
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  if (!mobile) return <>{children}</>;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="space-y-2" data-testid={`collapse-${id}`}>
      <button type="button" {...(open ? {} : { id })} aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full scroll-mt-16 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2.5 text-left shadow-card transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{open ? `Hide: ${label}` : label}</span>
          {!open && summary && <span className={alert ? "block truncate text-xs font-medium text-destructive" : "block truncate text-xs text-muted-foreground"}>{summary}</span>}
        </span>
        <Chevron className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {open && <div className="content-enter">{children}</div>}
    </div>
  );
}
