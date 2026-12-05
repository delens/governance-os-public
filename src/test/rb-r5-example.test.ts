import { describe, expect, it } from "vitest";
import { createBlankModel, upgradeModel, SCHEMA_VERSION } from "@/domain/seed";
import { buildNordvikExample } from "@/domain/examples/nordvik-trace";

describe("review-b R5: the finished example knows it is the example", () => {
  it("is marked on load and an older saved copy is marked when it loads", () => {
    const n = buildNordvikExample(createBlankModel());
    expect(n.kind).toBe("own");
    expect(n.example).toBe("nordvik");
    const old = { ...n, schemaVersion: SCHEMA_VERSION };
    delete old.example;
    expect(upgradeModel(old).example).toBe("nordvik");
  });
  it("a person's own empty model is not marked", () => {
    expect(upgradeModel({ ...createBlankModel(), kind: "own" }).example).toBeUndefined();
  });
});
