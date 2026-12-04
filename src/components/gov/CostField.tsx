import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { COST_DRIVERS, type CostDriver } from "@/domain/types";
import { CommitInput } from "./ui";
import { currencySign, type CostValue } from "@/domain/engine/cost";
import { useModel } from "@/store/model";

/** Estimated monthly cost of failure (in the model currency) and what drives it. */
export function CostField({ value, label, onChange, className }: { value: CostValue; label: string; onChange: (patch: { amount?: string; driver?: CostDriver }) => void; className?: string }) {
  const cur = useModel().currency ?? "EUR";
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <span className="text-[11px] text-muted-foreground" aria-hidden>{currencySign(cur)}</span>
      <CommitInput type="number" min={0} step={100} placeholder="cost / month" label={`Estimated monthly cost of ${label}, in ${cur}`} className="h-7 w-28 text-[11px]" value={value.costPerMonth ?? ""} onCommit={(v) => onChange({ amount: v })} />
      <Select value={value.costDriver ?? ""} onValueChange={(v) => onChange({ driver: v as CostDriver })}>
        <SelectTrigger className="h-7 w-32 text-[11px]" aria-label={`What drives the cost of ${label}`}><SelectValue placeholder="driver" /></SelectTrigger>
        <SelectContent>{COST_DRIVERS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}
