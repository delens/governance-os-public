import { useState } from "react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/cloud/session";
import { createBlankModel } from "@/domain/engine/from-answers";
import { createSeed } from "@/domain/seed";
import { toast } from "sonner";

export function ImportLocalDialog() {
  const { importOpen, setImportOpen, importLocalAsWorkspace, createAndOpen, workspaces } = useAuth();
  const [name, setName] = useState(workspaces.length ? "My model" : "Halvard Group");

  const run = async (kind: "local" | "demo" | "blank") => {
    try {
      if (kind === "local") {
        await importLocalAsWorkspace(name.trim() || "My workspace");
        toast.success("Local model saved to a workspace");
        return;
      }
      const model = kind === "blank" ? createBlankModel() : createSeed();
      const label = name.trim() || (kind === "blank" ? "New workspace" : "Halvard demo");
      await createAndOpen(label, model);
      setImportOpen(false);
      toast.success(kind === "blank" ? "Blank workspace created" : "Halvard demo saved to a workspace");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create a workspace");
    }
  };

  return (
    <AlertDialog open={importOpen} onOpenChange={setImportOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Save a workspace in the cloud?</AlertDialogTitle>
          <AlertDialogDescription>
            {workspaces.length
              ? "You already have a workspace open. You can also keep a copy of the model in this browser as a new workspace, start from the Halvard demo, or start blank."
              : "You are signed in and do not have a workspace yet. Save the model from this browser, start from the Halvard demo, or start a blank workspace."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Workspace name" />
        <AlertDialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setImportOpen(false)}>Not now</Button>
            <Button variant="outline" onClick={() => void run("blank")}>Start blank</Button>
            <Button variant="outline" onClick={() => void run("demo")}>Halvard demo</Button>
            <Button onClick={() => void run("local")}>Save this model</Button>
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
