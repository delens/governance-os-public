import { exceptionFigures } from "@/domain/engine/registers";
import type { ModelState } from "@/domain/types";
import { cn } from "@/lib/utils";

/** "Policy exceptions: N active, M expired", shown wherever the health score is the headline. The score itself ignores exceptions. */
export function ExceptionsPair({ m, className }: { m: ModelState; className?: string }) {
  const { active, expired } = exceptionFigures(m);
  return (
    <span data-testid="exceptions-pair" className={cn("block text-xs text-muted-foreground", className)}>
      Policy exceptions: {active} active, <span className={cn(expired > 0 && "font-semibold text-destructive")}>{expired} expired</span>
    </span>
  );
}
