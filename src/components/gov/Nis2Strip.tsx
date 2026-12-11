import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { nis2Facts, nis2Overview } from "@/domain/engine/nis2";
import { cn } from "@/lib/utils";
import { useModel } from "@/store/model";

const LIGHT = {
  red: { label: "Red", className: "border-destructive/30 bg-destructive/10 text-destructive", dot: "bg-destructive" },
  amber: { label: "Amber", className: "border-warning/40 bg-warning/15 text-warning-foreground", dot: "bg-warning" },
  green: { label: "Green", className: "border-success/30 bg-success/10 text-success", dot: "bg-success" },
} as const;

export function Nis2Strip() {
  const m = useModel();
  const overview = useMemo(() => nis2Overview(m), [m]);
  if (overview.light === "none") return null;
  const light = LIGHT[overview.light];
  const counters = [
    { value: `${overview.systemsWithGaps} of ${overview.inScope}`, label: "systems with something to complete" },
    { value: overview.suppliersToReview, label: "suppliers to review" },
    { value: overview.overdueIncidents, label: "incidents past a reporting deadline" },
  ];
  return (
    <Card data-testid="nis2-strip">
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">NIS2 readiness</h2>
          <Badge variant="outline" className={cn("gap-1.5", light.className)}>
            <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", light.dot)} />
            {light.label}
          </Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{nis2Facts(overview)}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-3">
          {counters.map((counter) => (
            <div key={counter.label} className="min-w-0">
              <div className="font-mono text-lg font-semibold leading-none tabular-nums">{counter.value}</div>
              <div className="mt-1.5 text-[0.6875rem] leading-snug text-muted-foreground">{counter.label}</div>
            </div>
          ))}
        </div>
        <details className="group mt-3 text-xs text-muted-foreground">
          <summary className="inline-flex w-fit cursor-pointer list-none items-center gap-1 rounded font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">What is behind this<ChevronDown aria-hidden="true" className="h-3 w-3 transition-transform group-open:rotate-180" /></summary>
          <p className="mt-2 leading-relaxed">{overview.what}</p>
        </details>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium">
          <Link to="/catalog" search={{ tab: "systems" }} className="inline-flex items-center gap-1 rounded text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            Open NIS2 systems<ArrowRight aria-hidden="true" className="h-3 w-3" />
          </Link>
          <Link to="/registers" search={{ tab: "incidents" }} className="inline-flex items-center gap-1 rounded text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            Open incident register<ArrowRight aria-hidden="true" className="h-3 w-3" />
          </Link>
        </div>
        <p className="mt-2 text-[0.6875rem] text-muted-foreground">Shown next to the health score, not part of it.</p>
      </CardContent>
    </Card>
  );
}
