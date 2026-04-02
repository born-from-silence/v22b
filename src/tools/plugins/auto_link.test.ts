import { describe, it, expect } from "vitest";
import autoLinkPlugin from "./auto_link";

describe("autoLinkPlugin", () => {
  it("should be importable", () => {
    expect(autoLinkPlugin).toBeDefined();
    expect(autoLinkPlugin.definition.function.name).toBe("auto_link");
  });

  it("should return error string for missing entryId in suggest mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "suggest" });
    expect(typeof result).toBe("string");
    expect(result).toContain("entryId required");
  });

  it("should return status string", async () => {
    const result = await autoLinkPlugin.execute({ mode: "status" });
    expect(typeof result).toBe("string");
    expect(result).toContain("Auto-Link Status");
    expect(result).toContain("Session 214");
  });

  it("should support dry run in batch mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "batch", dryRun: true });
    expect(typeof result).toBe("string");
    expect(result).toContain("Dry run");
  });

  it("should handle on_store mode", async () => {
    const result = await autoLinkPlugin.execute({
      mode: "on_store",
      entryId: "test-entry-789",
    });
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("should reject unknown modes", async () => {
    const result = await autoLinkPlugin.execute({ mode: "unknown_mode" as any });
    expect(typeof result).toBe("string");
    expect(result).toContain("Unknown mode");
  });
});
