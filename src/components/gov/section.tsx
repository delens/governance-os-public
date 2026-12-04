import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Card heading with an icon, a one-line description and an optional action on the right. */
export function SectionHeader({ icon: Icon, title, desc, action }: { icon: LucideIcon; title: string; desc: string; action?: ReactNode }) {
  return (
    <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b pb-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-md bg-accent p-1.5 text-accent-foreground"><Icon className="h-4 w-4" /></div>
        <div><CardTitle className="text-base">{title}</CardTitle><CardDescription className="mt-0.5 text-xs">{desc}</CardDescription></div>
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
  return <Badge variant="outline" className={cn("text-[10px]", printOnly && "hidden print:inline-flex", STATUS_TONE[s] ?? "bg-muted text-muted-foreground")}>{s}</Badge>;
}
