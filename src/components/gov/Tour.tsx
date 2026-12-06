import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FIRST_RUN_SLIDES } from "@/domain/guide";
import { OPEN_TOUR_EVENT } from "./tour-events";

const TOUR_SEEN_KEY = "govos-tour-v1";

/** Short first-run tour. Opens once for a new visitor, can be skipped, and can be reopened from the Help button. */
export function TourDialog({ suppressAuto = false }: { suppressAuto?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    // Not on a "page not found": the tour waits until the visitor reaches a real page.
    // The page can settle a moment after the shell mounts, so look once it has rendered.
    if (suppressAuto) return;
    const t = window.setTimeout(() => {
      if (document.querySelector('[data-testid="not-found"]')) return;
      try { if (localStorage.getItem(TOUR_SEEN_KEY) !== "1") setOpen(true); } catch { /* storage blocked: skip the auto tour */ }
    }, 300);
    return () => window.clearTimeout(t);
  }, [suppressAuto]);

  useEffect(() => {
    const on = () => { setI(0); setOpen(true); };
    window.addEventListener(OPEN_TOUR_EVENT, on);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, on);
  }, []);

  const close = () => {
    try { localStorage.setItem(TOUR_SEEN_KEY, "1"); } catch { /* ignore */ }
    setOpen(false);
  };
  const slide = FIRST_RUN_SLIDES[i];
  if (!slide) return null;
  const last = i === FIRST_RUN_SLIDES.length - 1;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) close(); }}>
      <DialogContent className="max-w-md border-primary/15">
        <DialogHeader>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Quick tour · {i + 1} of {FIRST_RUN_SLIDES.length}</p>
          <DialogTitle>{slide.title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-foreground/80">{slide.body}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center gap-1.5" aria-hidden>
          {FIRST_RUN_SLIDES.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${n === i ? "w-8 bg-primary" : "w-5 bg-muted"}`} />)}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={close}>Skip tour</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="outline" onClick={() => setI(i - 1)}>Back</Button>}
            {last ? <Button onClick={close}>Got it</Button> : <Button onClick={() => setI(i + 1)}>Next</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
