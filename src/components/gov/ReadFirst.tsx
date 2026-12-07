import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type Fact = [label: string, value: ReactNode, warn?: boolean];

/** A labelled field in an editor: the caption names the group, so screen readers announce it with the control inside. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const id = useId();
  return <div role="group" aria-labelledby={id} className={cn("space-y-1 text-xs", className)}><div id={id} className="font-medium text-muted-foreground">{label}</div>{children}</div>;
}

export function ReadField({ label, warn = false, children }: { label: string; warn?: boolean; children: ReactNode }) {
  return (
    <div className="contents min-w-0 sm:block">
      <dt className="text-xs font-normal leading-4 text-muted-foreground">{label}</dt>
      <dd className={cn("break-words text-xs font-medium leading-5", warn && "text-warning-foreground")}>{children}</dd>
    </div>
  );
}

/** A record shown read-first: the facts that matter and what is missing; every field is edited in a side drawer. */
export function ReadFirstCard({ title, badge, lead, menu, facts, gaps, description, sub, testId, dense = false, children }: { title: string; badge?: ReactNode; lead?: ReactNode; menu?: ReactNode; facts: Fact[]; gaps: (string | false | null | undefined)[]; description: string; sub?: ReactNode; testId: string; dense?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const missing = gaps.filter(Boolean) as string[];
  return (
    <Card data-testid={testId} className="transition-[border-color,box-shadow] hover:border-primary/20">
      <CardContent className={cn("grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start", dense ? "gap-2 px-4 py-2 sm:items-center" : "gap-2 p-3 sm:gap-3 sm:p-5 sm:pt-0")}>
        <div className={cn("min-w-0", !dense && "sm:pt-4", dense ? "space-y-1 lg:flex lg:flex-wrap lg:items-center lg:gap-x-5 lg:space-y-0" : "space-y-1.5")}>
          <div className={cn("flex flex-wrap items-center gap-2", dense && "lg:min-w-[18rem] lg:max-w-[26rem]")}>{lead}<CardTitle className={dense ? "text-sm" : "text-base"}>{title}</CardTitle>{badge}</div>
          {sub}
          {dense ? (
            <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
              {facts.map(([label, value, warn]) => (
                <div key={label} className="flex min-w-0 items-baseline gap-1">
                  <dt className="font-normal text-muted-foreground">{label}</dt>
                  <dd className={cn("min-w-0 break-words font-medium", warn && "text-warning-foreground")}>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <dl className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-2 sm:gap-x-4 sm:gap-y-2.5 lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]" data-testid="record-facts">
              {facts.map(([label, value, warn]) => <ReadField key={label} label={label} warn={!!warn}>{value}</ReadField>)}
            </dl>
          )}
          {missing.length > 0 && <p className={cn("text-xs text-warning-foreground", dense && "lg:basis-full")} data-testid="record-gaps">To complete: {missing.join(", ")}.</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1 border-t pt-2 sm:justify-end sm:self-start sm:border-0 sm:pt-4">
          <Button size="sm" variant="outline" aria-label={`Edit ${title}`} onClick={() => setOpen(true)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
          {menu}
        </div>
      </CardContent>
      <RecordSheet open={open} onOpenChange={setOpen} title={title} description={description}>{children}</RecordSheet>
    </Card>
  );
}

/** The side drawer that edits one record; the card view and the table view open the same one. */
export function RecordSheet({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
