import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { createSeed } from "@/domain/seed";
import { allRegistersSheets } from "@/domain/engine/sheet-export";
import { buildXlsx, crc32, sheetNames } from "@/lib/xlsx-writer";

/** Read a stored ZIP back: name -> text. */
function unzip(b: Uint8Array): Map<string, string> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Map<string, string>();
  let p = 0;
  while (v.getUint32(p, true) === 0x04034b50) {
    const method = v.getUint16(p + 8, true), size = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), x = v.getUint16(p + 28, true);
    const name = new TextDecoder().decode(b.subarray(p + 30, p + 30 + n));
    const data = b.subarray(p + 30 + n + x, p + 30 + n + x + size);
    expect(crc32(data)).toBe(v.getUint32(p + 14, true));
    out.set(name, new TextDecoder().decode(method === 0 ? data : inflateRawSync(data)));
    p += 30 + n + x + size;
  }
  return out;
}

describe("review-b R13: every register in one Excel file", () => {
  it("has a contents sheet and one sheet per list, with the CSV headers", () => {
    const sheets = allRegistersSheets(createSeed());
    expect(sheets[0]!.name).toBe("Contents");
    expect(sheets.map((s) => s.name)).toContain("Policy exceptions");
    expect(sheets.find((s) => s.name === "Retention")!.rows[0]).toEqual(["Record class", "Basis", "Months", "Trigger", "Action", "Systems", "Processing records", "Owner", "Legal hold", "Last disposal"]);
    expect(typeof sheets.find((s) => s.name === "Retention")!.rows[1]![2]).toBe("number");
    expect(sheets.length).toBe(15);
  });
  it("writes a valid workbook: parts, sheet names, escaped text", () => {
    const files = unzip(buildXlsx(allRegistersSheets(createSeed())));
    expect(files.has("[Content_Types].xml")).toBe(true);
    expect(files.get("xl/workbook.xml")).toContain('name="Policy exceptions"');
    expect([...files.keys()].filter((k) => k.startsWith("xl/worksheets/"))).toHaveLength(15);
    const x = unzip(buildXlsx([{ name: "A/B", rows: [["h"], ["<a & b>"], ["=1+1"]] }]));
    expect(x.get("xl/worksheets/sheet1.xml")).toContain("&lt;a &amp; b&gt;");
    expect(x.get("xl/worksheets/sheet1.xml")).toContain('t="inlineStr"');
    expect(x.get("xl/workbook.xml")).toContain('name="A B"');
  });
  it("keeps sheet names short and unique", () => {
    expect(sheetNames(["x".repeat(40), "x".repeat(40)]).map((s) => s.length).every((n) => n <= 31)).toBe(true);
    expect(new Set(sheetNames(["Data", "data"])).size).toBe(2);
  });
});
