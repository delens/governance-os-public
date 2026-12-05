/** Small browser helpers shared by pages. */

export function download(name: string, content: string | Uint8Array, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download binary content (e.g. an .xlsx workbook). */
export function downloadBytes(name: string, bytes: Uint8Array, type: string) {
  download(name, bytes, type);
}

/** Every register in one Excel workbook; the writer loads only when asked. */
export async function downloadRegistersWorkbook(m: import("@/domain/types").ModelState) {
  const [{ buildXlsx }, { allRegistersSheets, xlsxFileName }] = await Promise.all([import("@/lib/xlsx-writer"), import("@/domain/engine/sheet-export")]);
  downloadBytes(xlsxFileName(m), buildXlsx(allRegistersSheets(m)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export const tabSearch = (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {});
