import { useRef, useState } from "react";
import { FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MODEL_FILE_MAX_BYTES, parseModelFile } from "@/domain/engine/model-file";
import { useGov } from "@/store/model";

export const MODEL_FILE_HINT = "Keep a copy or move it to another computer, no account needed.";

/** Open a model saved with "Save to file". Validates the file and upgrades older versions before it replaces the current model. */
export function OpenModelFileDialog({ open, onOpenChange, workspaceName }: { open: boolean; onOpenChange: (v: boolean) => void; workspaceName?: string | null | undefined }) {
  const importModel = useGov((s) => s.importModel);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      if (f.size > MODEL_FILE_MAX_BYTES) { setError("This file is too large to be a Governance OS model (over 5 MB)."); return; }
      const res = parseModelFile(await f.text());
      if (!res.ok) { setError(res.error); return; }
      importModel(res.model);
      onOpenChange(false);
      toast.success("Model opened", { description: res.summary });
    } catch {
      setError("The file could not be read.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setError(null); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Open a model from a file</DialogTitle>
          <DialogDescription>{MODEL_FILE_HINT} Choose a file saved with “Save to file”. It replaces the model you are working on{workspaceName ? ` in “${workspaceName}”` : " in this browser"}, so save that one first if you want to keep it.</DialogDescription>
        </DialogHeader>
        <input ref={input} type="file" accept="application/json,.json" className="hidden" data-testid="open-model-file" onChange={(e) => void onFile(e.target.files?.[0])} />
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => input.current?.click()}><FolderOpen className="h-4 w-4" />Choose file</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
