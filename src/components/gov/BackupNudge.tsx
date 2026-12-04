import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { backupStatus, readBackup, type BackupRecord } from "@/lib/backup";
import { saveModelFile } from "@/lib/save-file";
import type { ModelState } from "@/domain/types";

/** Header button that appears for a person's own model once enough work exists only in this browser. */
export function BackupNudge({ model }: { model: ModelState }) {
  const [record, setRecord] = useState<BackupRecord | null>(null);
  useEffect(() => {
    const read = () => setRecord(readBackup());
    read();
    window.addEventListener("govos-backup", read);
    return () => window.removeEventListener("govos-backup", read);
  }, []);
  const s = backupStatus(model, record);
  if (!s.nudge) return null;
  return (
    <Button type="button" size="sm" variant="outline" data-testid="backup-nudge" className="h-8 border-warning/50 bg-warning/10 text-xs" title={s.message} aria-label={`Save a copy to a file. ${s.message}`} onClick={() => saveModelFile(model)}>
      <Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Save a copy · {s.changes} unsaved</span><span className="sm:hidden">Save</span>
    </Button>
  );
}
