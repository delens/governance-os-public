/** A note as the importers write it: the row and the sentence. */
export interface RowNote { row: number; message: string }
export interface NoteGroup { message: string; rows: number[] }

/**
 * Repeats of the same sentence become one line with the rows it applies to, in the order the
 * sentence first appears: 'Owner "X" matches no role' for rows 2, 3 and 7 becomes one note of 3 rows.
 */
export function groupNotes(notes: readonly RowNote[]): NoteGroup[] {
  const by = new Map<string, number[]>();
  for (const n of notes) by.set(n.message, [...(by.get(n.message) ?? []), n.row]);
  return [...by.entries()].map(([message, rows]) => ({ message, rows }));
}

/** "row 4", "rows 2, 3 and 7", "rows 2, 3, 4, 5, 6 and 14 more". */
export function rowsLabel(rows: readonly number[], show = 5): string {
  if (rows.length === 1) return `row ${rows[0]}`;
  const head = rows.slice(0, show);
  const rest = rows.length - head.length;
  if (rest > 0) return `rows ${head.join(", ")} and ${rest} more`;
  return `rows ${head.slice(0, -1).join(", ")} and ${head.at(-1)}`;
}

/** Same sentence skipped for several rows is grouped the same way (reason instead of message). */
export function groupSkipped(skipped: readonly { row: number; reason: string }[]): NoteGroup[] {
  return groupNotes(skipped.map((s) => ({ row: s.row, message: s.reason })));
}
