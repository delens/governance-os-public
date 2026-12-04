import { toast } from "sonner";
import { recordBackup } from "@/lib/backup";
import { download } from "@/lib/gov-utils";
import { modelFileName, modelFileText } from "@/domain/engine/model-file";
import type { ModelState } from "@/domain/types";

/** Saves the model to a file and remembers it, so the reminder resets. Shared by the menu and the header button. */
export function saveModelFile(model: ModelState): void {
  download(modelFileName(model), modelFileText(model));
  recordBackup(model);
  window.dispatchEvent(new Event("govos-backup"));
  toast.success("Model saved to a file", { description: "Keep a copy or move it to another computer, no account needed." });
}

