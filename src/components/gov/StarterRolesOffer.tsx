import { Button } from "@/components/ui/button";
import { applyStarterRoles, declineStarterRoles, missingStarterRoles, needsStarterRoleOffer } from "@/domain/starter-roles";
import { useGov, useModel } from "@/store/model";
import { toast } from "sonner";

/** Shown on thin own models so existing workspaces can pick up the starter role pack without a silent overwrite. */
export function StarterRolesOffer() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  if (!needsStarterRoleOffer(m)) return null;
  const n = missingStarterRoles(m).length;
  return (
    <div className="rounded-lg border bg-card px-4 py-3 text-sm">
      <p className="font-medium">Add typical roles for a mid-size company?</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        This model only has a few roles, and nobody is named yet. You can add {n} starter roles — data owners, stewards, a custodian, privacy and security leads — then rename them and assign people. We will not add demo data or invented names.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { edit((x) => { applyStarterRoles(x); }); toast.success("Starter roles added", { description: "They are templates. Assign people when you are ready." }); }}>Add starter roles</Button>
        <Button size="sm" variant="ghost" onClick={() => { edit((x) => { declineStarterRoles(x); }); }}>Not now</Button>
      </div>
    </div>
  );
}
