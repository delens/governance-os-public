import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Chips with remove buttons plus an "add" select, for lists of CDE or system ids. */
export function IdChips({ ids, options, onChange, addLabel, label }: { ids: string[]; options: { id: string; name: string }[]; onChange: (ids: string[]) => void; addLabel: string; label: string }) {
  const name = (id: string) => options.find((o) => o.id === id)?.name ?? id;
  const rest = options.filter((o) => !ids.includes(o.id));
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <Badge key={id} variant="outline" className="gap-1 pr-1 text-xs font-normal">{name(id)}
            <button type="button" className="rounded p-0.5 hover:bg-muted" aria-label={`Remove ${name(id)} from ${label}`} onClick={() => onChange(ids.filter((x) => x !== id))}><X className="h-3 w-3" /></button>
          </Badge>
        ))}
        {!ids.length && <span className="text-xs text-muted-foreground">None yet</span>}
      </div>
      {rest.length > 0 && (
        <Select value="" onValueChange={(v) => onChange([...ids, v])}>
          <SelectTrigger className="h-7 text-xs text-muted-foreground" aria-label={`${addLabel} (${label})`}><SelectValue placeholder={`+ ${addLabel}`} /></SelectTrigger>
          <SelectContent>{rest.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );
}
