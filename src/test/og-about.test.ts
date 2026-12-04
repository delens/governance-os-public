import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("link preview image and About credit", () => {
  it("the home page has a large preview image with absolute URLs; the root sets none", () => {
    const home = src("src/routes/index.tsx");
    expect(home).toContain('{ property: "og:image", content: "https://governance-os.onrender.com/og-image.png" }');
    expect(home).toContain('{ name: "twitter:card", content: "summary_large_image" }');
    expect(home).toContain('{ name: "twitter:image", content: "https://governance-os.onrender.com/og-image.png" }');
    expect(src("src/routes/__root.tsx")).not.toMatch(/property: "og:image"/);
    const png = readFileSync(join(process.cwd(), "public/og-image.png"));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("About names Patrick Lens and nothing else about the person", () => {
    const about = src("src/routes/about.tsx");
    expect(about).toContain("Patrick Lens");
    expect(about).not.toMatch(/mailto:|@[a-z]+\.[a-z]/i);
  });
});
