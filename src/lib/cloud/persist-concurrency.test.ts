import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/domain/seed";

// A fake workspaces table: one row whose updated_at moves on every write, like the database trigger.
const row = { id: "w1", updated_at: "2026-12-04T00:00:00.000Z", writes: 0 };
let tick = 0;
function fakeClient() {
  return {
    from: () => ({
      update: (_patch: unknown) => {
        const filters: { id?: string; updated_at?: string } = {};
        const q = {
          eq(col: "id" | "updated_at", v: string) { filters[col] = v; return q; },
          async select() {
            if (filters.id !== row.id) return { data: [], error: null };
            if (filters.updated_at && filters.updated_at !== row.updated_at) return { data: [], error: null };
            row.writes += 1;
            row.updated_at = `2026-12-04T00:00:0${++tick}.000Z`;
            return { data: [{ updated_at: row.updated_at }], error: null };
          },
        };
        return q;
      },
    }),
  };
}
vi.mock("./client", () => ({ getSupabase: () => fakeClient(), isCloudConfigured: () => true }));

const { saveWorkspace, rememberStamp, forgetStamp, isSaveConflict, CONFLICT_MESSAGE } = await import("./persist");

describe("cloud saves do not overwrite someone else's save", () => {
  beforeEach(() => { row.updated_at = "2026-12-04T00:00:00.000Z"; row.writes = 0; tick = 0; rememberStamp("w1", row.updated_at); });

  it("back-to-back saves from this tab go through one after another", async () => {
    const m = createSeed();
    await Promise.all([saveWorkspace("w1", m), saveWorkspace("w1", m), saveWorkspace("w1", m)]);
    expect(row.writes).toBe(3);
  });

  it("a save after another tab wrote is refused with a plain message", async () => {
    row.updated_at = "2026-12-04T09:00:00.000Z"; // someone else saved
    const err = await saveWorkspace("w1", createSeed()).catch((e: unknown) => e);
    expect(isSaveConflict(err)).toBe(true);
    expect((err as Error).message).toBe(CONFLICT_MESSAGE);
    expect(row.writes).toBe(0);
  });

  it("'keep mine' forgets the stamp and the next save writes over", async () => {
    row.updated_at = "2026-12-04T09:00:00.000Z";
    forgetStamp("w1");
    await saveWorkspace("w1", createSeed());
    expect(row.writes).toBe(1);
  });

  it("a conflict does not block the queue for later saves", async () => {
    row.updated_at = "2026-12-04T09:00:00.000Z";
    expect(await saveWorkspace("w1", createSeed()).catch(() => "conflict")).toBe("conflict");
    rememberStamp("w1", "2026-12-04T09:00:00.000Z"); // reloaded their version
    await saveWorkspace("w1", createSeed());
    expect(row.writes).toBe(1);
  });
});
