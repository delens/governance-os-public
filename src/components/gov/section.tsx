import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Card heading with an icon, a one-line description and an optional action on the right. */
export function SectionHeader({ icon: Icon, title, desc, action }: { icon: LucideIcon; title: string; desc: string; action?: ReactNode }) {
  return (
    <CardHeader className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 space-y-0 border-b pb-3 sm:flex sm:flex-row sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 shrink-0 rounded-lg bg-accent p-1.5 text-accent-foreground"><Icon className="h-4 w-4" /></div>
        <div className="min-w-0"><CardTitle className="text-base">{title}</CardTitle><CardDescription className="mt-0.5 text-xs">{desc}</CardDescription></div>
      </div>
      {action && <div className="shrink-0 print:hidden">{action}</div>}
    </CardHeader>
  );
}

const STATUS_TONE: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  "In progress": "bg-accent text-accent-foreground",
  "In review": "bg-warning/25 text-warning-foreground border-warning/40",
  Done: "bg-success/15 text-success border-success/30",
  Approved: "bg-success/15 text-success border-success/30",
  Rejected: "bg-destructive/15 text-destructive border-destructive/30",
};

/** Status as a coloured pill. Hidden on screen next to a status picker; shown when printed. */
export function StatusBadge({ s, printOnly = true }: { s: string; printOnly?: boolean }) {
  return <Badge variant="outline" className={cn("text-xs", printOnly && "hidden print:inline-flex", STATUS_TONE[s] ?? "bg-muted text-muted-foreground")}>{s}</Badge>;
}
