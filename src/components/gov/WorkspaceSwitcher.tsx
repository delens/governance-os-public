import { useState } from "react";
import { ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/lib/cloud/session";
import { createBlankModel } from "@/domain/engine/from-answers";
import { createSeed } from "@/domain/seed";
import { toast } from "sonner";

export function WorkspaceSwitcher() {
  const { user, workspaces, current, openWorkspace, createAndOpen, saving, saveError, saveConflict, resolveConflict } = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!user) return null;

  const onCreate = async (kind: "named" | "blank" | "demo") => {
    const n = name.trim() || (kind === "blank" ? "New workspace" : kind === "demo" ? "Halvard demo" : "New workspace");
    try {
      const model = kind === "blank" ? createBlankModel() : kind === "demo" ? createSeed() : undefined;
      await createAndOpen(n, model);
      setName("");
      setOpen(false);
      toast.success(`Opened ${n}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create a workspace");
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="max-w-[16rem] justify-between font-normal">
            <span className="truncate">{current?.name ?? "No workspace yet"}</span>
            <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-2">
          <p className="px-2 py-1 text-xs font-medium text-muted-foreground">Workspaces</p>
          <ul className="mb-2 max-h-56 overflow-auto">
            {workspaces.length === 0 && (
              <li className="px-2 py-2 text-sm text-muted-foreground">None yet — save the local model or create one.</li>
            )}
            {workspaces.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => { void openWorkspace(w.id).then(() => setOpen(false)); }}
                >
                  <span className="truncate">{w.name}</span>
                  {current?.id === w.id && <span className="text-xs text-muted-foreground">Current</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="space-y-2 border-t pt-2">
            <div className="flex gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name a workspace"
                className="h-8"
                onKeyDown={(e) => { if (e.key === "Enter") void onCreate("named"); }}
              />
              <Button size="sm" className="h-8 shrink-0" onClick={() => void onCreate("named")} aria-label="Create from current model"><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void onCreate("blank")}>Blank workspace</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void onCreate("demo")}>Halvard demo</Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {saving && <span className="hidden text-xs text-muted-foreground sm:inline">Saving…</span>}
      {saveConflict ? (
        <span role="alert" className="flex items-center gap-1 text-xs text-destructive" title={saveError ?? undefined}>
          <span className="hidden sm:inline">Changed elsewhere:</span>
          <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => void resolveConflict("reload")}>Reload theirs</Button>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => void resolveConflict("keep")}>Keep mine</Button>
        </span>
      ) : saveError && <span className="hidden text-xs text-destructive sm:inline" title={saveError}>Save failed</span>}
    </div>
  );
}
