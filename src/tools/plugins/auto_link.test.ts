/**
 * Auto-Link Plugin Tests - Session 214 Enhanced Version
 * Tests the semantic similarity-based cross-session linking
 */
import { describe, it, expect } from "vitest";
import autoLinkPlugin from "./auto_link";

describe("autoLinkPlugin", () => {
  it("should be importable", () => {
    expect(autoLinkPlugin).toBeDefined();
    expect(autoLinkPlugin.definition.function.name).toBe("auto_link");
  });

  it("should return error for missing entryId in suggest mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "suggest" });
    expect(result.success).toBe(false);
    expect(result.message).toContain("entryId required");
  });

  it("should return status with semantic match tracking", async () => {
    const result = await autoLinkPlugin.execute({ mode: "status" });
    expect(result.success).toBe(true);
    expect(result.stats).toBeDefined();
    expect(result.orphanedCount).toBeDefined();
    expect(result.totalLinks).toBeDefined();
    expect(result.enhancement).toContain("Session 214");
  });

  it("should support dry run in batch mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "batch", dryRun: true });
    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.orphanedCount).toBeDefined();
  });

  it("should apply links with dry run option", async () => {
    const result = await autoLinkPlugin.execute({ 
      mode: "apply", 
      entryId: "test-entry-123",
      dryRun: true 
    });
    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.wouldCreate).toBeDefined();
  });

  it("should support custom threshold", async () => {
    const result = await autoLinkPlugin.execute({
      mode: "suggest",
      entryId: "test-entry-456",
      threshold: 0.3,
    });
    expect(result.success).toBe(true);
    expect(result.suggestions).toBeDefined();
  });

  it("should handle on_store mode", async () => {
    const result = await autoLinkPlugin.execute({
      mode: "on_store",
      entryId: "test-entry-789",
    });
    expect(result.success).toBe(true);
    expect(result.entryId).toBe("test-entry-789");
  });

  it("should reject unknown modes", async () => {
    const result = await autoLinkPlugin.execute({ mode: "unknown_mode" as any });
    expect(result.success).toBe(false);
    expect(result.message).toContain("Unknown mode");
  });
});

describe("Enhanced Auto-Link (Session 214)", () => {
  it("should include semantic similarity weighting in calculations", async () => {
    const result = await autoLinkPlugin.execute({ mode: "status" });
    expect(result.success).toBe(true);
    expect(result.enhancement).toContain("semantic similarity");
  });

  it("should track semantic vs tag matches in stats", async () => {
    const result = await autoLinkPlugin.execute({ mode: "status" });
    expect(result.success).toBe(true);
    const stats = result.stats as Record<string, any>;
    expect(stats.semanticMatches).toBeDefined();
    expect(stats.tagMatches).toBeDefined();
  });
});
