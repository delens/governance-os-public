import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { applyStarterPack, needsStarterPack, starterPackFor, weakestMission } from "@/domain/engine/starter-pack";
import { useGov, useModel } from "@/store/model";

/** After the check: one click adds starter processes and critical data for the weakest area. */
export function StarterPackOffer() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  if (!needsStarterPack(m)) return null;
  const w = weakestMission(m)!;
  const pack = starterPackFor(w.id);
  if (!pack) return null;
  const add = () => {
    let added = { processes: 0, cdes: 0 };
    edit((x) => { added = applyStarterPack(x, w.id); });
    toast.success("Starter items added", { description: `${added.processes} processes and ${added.cdes} critical data elements. Name an owner for each next.` });
  };
  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm" data-testid="starter-pack">
      <p className="font-medium">Your weakest area is {w.name} ({w.score} of {w.target}). Start there?</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">One click adds {pack.processes.length} starter processes and {pack.cdes.length} critical data elements for it: {[...pack.processes.map((p) => p.name), ...pack.cdes.map((c) => c.name)].join(", ")}. Rename or delete any of them later.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={add}>Add the starter items</Button>
        <Button size="sm" variant="ghost" onClick={() => edit((x) => { x.starterPackDone = true; })}>Skip</Button>
        <Link to="/assess" className="text-xs text-muted-foreground underline-offset-2 hover:underline">See all areas</Link>
      </div>
    </div>
  );
}
