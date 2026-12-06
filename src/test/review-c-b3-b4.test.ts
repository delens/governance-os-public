import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { isQuotaError, onStorageWriteFail, safeStateStorage, storageGet, storageSet } from "@/lib/safe-storage";

describe("review C B4: browser storage never throws", () => {
  afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });
  it("a full quota returns false and tells the listener; reads still work", () => {
    storageSet("k", "1");
    const quota = new DOMException("full", "QuotaExceededError");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw quota; });
    const seen: unknown[] = [];
    const off = onStorageWriteFail((_k, e) => seen.push(e));
    expect(storageSet("k", "2")).toBe(false);
    expect(() => safeStateStorage.setItem("govos-state-v1", "{}")).not.toThrow();
    off();
    expect(seen).toHaveLength(2);
    expect(isQuotaError(seen[0])).toBe(true);
    expect(storageGet("k")).toBe("1");
  });
  it("blocked storage reads as empty", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("denied", "SecurityError"); });
    expect(storageGet("x")).toBeNull();
  });
  it("the model store, the nav groups and the workspace id go through it, and the shell shows a toast", () => {
    expect(readFileSync("src/store/model.ts", "utf8")).toContain("createJSONStorage(() => safeStateStorage)");
    const shell = readFileSync("src/components/gov/AppShell.tsx", "utf8");
    expect(shell).not.toMatch(/window\.localStorage/);
    expect(shell).toContain("onStorageWriteFail(");
    expect(readFileSync("src/lib/cloud/persist.ts", "utf8")).not.toMatch(/\blocalStorage\./);
  });
});

describe("review C B3: success colours reach AA", () => {
  it("light mode puts near-white text on the success green", () => {
    const css = readFileSync("src/styles.css", "utf8");
    // --success oklch(0.48 0.12 155) with near-white text is 5.9:1 (was 3.18:1 with dark text).
    expect(css).toMatch(/--success: oklch\(0\.48 0\.12 155\);\s*--success-foreground: oklch\(0\.985 /);
  });
});
