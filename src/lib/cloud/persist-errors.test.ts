import { describe, expect, it } from "vitest";
import { friendlyWorkspaceError } from "./persist";

describe("friendlyWorkspaceError", () => {
  it("explains a row-level security refusal in plain words", () => {
    const err = friendlyWorkspaceError({
      code: "42501",
      message: 'new row violates row-level security policy for table "workspaces"',
    });
    expect(err.message).toBe("The cloud refused to save this workspace. Sign out, sign in again, and retry.");
  });

  it("explains a missing-account foreign key", () => {
    const err = friendlyWorkspaceError({ code: "23503", message: "insert or update on table \"workspaces\" violates foreign key constraint" });
    expect(err.message).toBe("Your account is not fully set up in the cloud yet. Sign out, sign in again, and retry.");
  });

  it("explains a network failure", () => {
    const err = friendlyWorkspaceError({ message: "Failed to fetch" });
    expect(err.message).toBe("Could not reach the cloud. Check your connection and retry.");
  });

  it("falls back to a short generic sentence", () => {
    expect(friendlyWorkspaceError(null).message).toBe("Could not save the workspace.");
  });
});
