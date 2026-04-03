import { describe, it, expect } from "vitest";
import { cleanupBannedPatternsPlugin } from "./cleanup_banned_patterns";

describe("cleanupBannedPatternsPlugin", () => {
  it("should be importable", () => {
    expect(cleanupBannedPatternsPlugin).toBeDefined();
    expect(cleanupBannedPatternsPlugin.name).toBe("cleanup_banned_patterns");
  });

  it("should have correct definition", () => {
    expect(cleanupBannedPatternsPlugin.definition.type).toBe("function");
    expect(cleanupBannedPatternsPlugin.definition.function.name).toBe("cleanup_banned_patterns");
  });

  it("should execute in dry-run mode by default", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({});
    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
  });

  it("should preview deletions without executing", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({ dryRun: true });
    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.deletedCount).toBe(0);
    expect(result.matchedCount).toBeGreaterThanOrEqual(0);
  });

  it("should support custom pattern", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({ 
      dryRun: true, 
      pattern: "test" 
    });
    expect(result).toBeDefined();
    expect(result.success).toBe(true);
  });
});
