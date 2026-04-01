import { describe, it, expect } from "vitest";

describe("sessionImportPlugin", () => {
  it("should be importable", async () => {
    const { sessionImportPlugin } = await import("./session_import");
    expect(sessionImportPlugin).toBeDefined();
    expect(sessionImportPlugin.definition).toBeDefined();
  });
});
