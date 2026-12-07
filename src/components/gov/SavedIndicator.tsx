import { Download, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { backupStatus, exportAgo, unsavedEdits } from "@/lib/backup";
import { useBackupRecord } from "@/hooks/use-backup-record";
import { saveModelFile } from "@/lib/save-file";
import type { ModelState } from "@/domain/types";

/** Header line for a model that lives only in this browser: where it is saved, when a file copy was last made, and a quick export. No server, no account. */
export function SavedIndicator({ model, canExport, hideWhenNudging }: { model: ModelState; canExport: boolean; hideWhenNudging: boolean }) {
  const record = useBackupRecord();
  const s = backupStatus(model, record);
  // The orange "Save a copy" button takes this place once enough unsaved work has piled up.
  if (hideWhenNudging && s.nudge) return null;
  const ago = exportAgo(s.lastSaved);
  const label = `Saved in this browser · last export: ${ago}`;
  return (
    <div data-testid="saved-indicator" className="flex items-center gap-1 text-xs text-muted-foreground" title={s.message}>
      <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="hidden whitespace-nowrap lg:inline" data-testid="saved-indicator-text">{label}</span>
      <span className="sr-only lg:hidden">{label}</span>
      {canExport && (
        <Button type="button" size="sm" variant="ghost" data-testid="saved-indicator-export" className="h-8 px-2 text-xs" aria-label={`Export a copy to a file. ${label}`} onClick={() => saveModelFile(model)}>
          <Download className="h-3.5 w-3.5" /><span className="ml-1 hidden sm:inline">Export</span>
        </Button>
      )}
    </div>
  );
}

/** Shown inside the reset and switch dialogs when they would throw away edits that no file holds. */
export function UnsavedWarning({ model, canExport }: { model: ModelState; canExport: boolean }) {
  const record = useBackupRecord();
  const n = unsavedEdits(model, record);
  if (n === 0) return null;
  const since = record && record.version <= model.version ? `since your last export (${exportAgo(record.at)})` : "and you have not exported a file yet";
  return (
    <div data-testid="unsaved-warning" role="alert" className="rounded-md border border-warning/50 bg-warning/10 p-2.5 text-sm text-foreground">
      <p>{n} {n === 1 ? "change is" : "changes are"} not saved to a file {since}. Continuing will lose {n === 1 ? "it" : "them"}.</p>
      {canExport && <Button type="button" size="sm" variant="outline" className="mt-2 h-10 sm:h-8" data-testid="unsaved-save-first" onClick={() => saveModelFile(model)}><Download className="h-3.5 w-3.5" />Save a copy first</Button>}
    </div>
  );
}
