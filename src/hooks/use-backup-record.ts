import { useEffect, useState } from "react";
import { readBackup, type BackupRecord } from "@/lib/backup";

/** The last file save, kept fresh when a file is saved from anywhere in the app. */
export function useBackupRecord(): BackupRecord | null {
  const [record, setRecord] = useState<BackupRecord | null>(null);
  useEffect(() => {
    const read = () => setRecord(readBackup());
    read();
    window.addEventListener("govos-backup", read);
    return () => window.removeEventListener("govos-backup", read);
  }, []);
  return record;
}
