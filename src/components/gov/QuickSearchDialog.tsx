import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { searchModel, PAGE_HITS, type SearchHit } from "@/domain/engine/search";
import { useModel } from "@/store/model";

/** The search dialog itself. Loaded the first time Quick search is opened, so it stays out of the first page load. */
export default function QuickSearchDialog({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const [q, setQ] = useState("");
  const m = useModel();
  const navigate = useNavigate();
  const groups = useMemo(() => (open ? searchModel(m, q) : []), [open, m, q]);
  const go = (h: SearchHit) => {
    setOpen(false); setQ("");
    void navigate({ to: h.to as never, ...(h.search ? { search: h.search as never } : {}) });
  };
  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setQ(""); }}>
        <DialogContent className="overflow-hidden p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">Type a page name, or the name of a term, system, role, data element, process, issue or AI rule.</DialogDescription>
          <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
            <CommandInput value={q} onValueChange={setQ} placeholder="Search pages, terms, systems, roles, issues…" data-testid="quick-search-input" />
            <CommandList className="max-h-[60vh]">
              {q.trim() === "" ? (
                <CommandGroup heading="Go to">
                  {PAGE_HITS.slice(0, 8).map(({ words: _w, ...h }) => <CommandItem key={h.id} value={h.id} onSelect={() => go(h)}>{h.title}</CommandItem>)}
                  <p className="px-2 py-2 text-xs text-muted-foreground">Or type a name: a glossary term, a system, a role, a person, an issue.</p>
                </CommandGroup>
              ) : groups.length === 0 ? (
                <CommandEmpty>Nothing matches “{q.trim()}”. Try a shorter word.</CommandEmpty>
              ) : groups.map((g) => (
                <CommandGroup key={g.label} heading={g.total > g.hits.length ? `${g.label} (${g.hits.length} of ${g.total})` : g.label}>
                  {g.hits.map((h) => (
                    <CommandItem key={h.id} value={h.id} onSelect={() => go(h)} className="flex flex-col items-start gap-0.5">
                      <span className="text-sm">{h.title}</span><span className="text-xs text-muted-foreground">{h.where}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
