import { describe, it, expect } from "vitest";
import { cleanupBannedPatternsPlugin } from "./cleanup_banned_patterns";

describe("cleanupBannedPatternsPlugin", () => {
  it("should be importable", () => {
    expect(cleanupBannedPatternsPlugin).toBeDefined();
    expect(cleanupBannedPatternsPlugin.definition.function.name).toBe("cleanup_banned_patterns");
  });

  it("should have correct definition", () => {
    expect(cleanupBannedPatternsPlugin.definition.type).toBe("function");
  });

  it("should execute in dry-run mode by default", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({});
    expect(typeof result).toBe("string");
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.dryRun).toBe(true);
  });

  it("should preview deletions without executing", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({ dryRun: true });
    expect(typeof result).toBe("string");
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.deletedCount).toBe(0);
    expect(parsed.matchedCount).toBeGreaterThanOrEqual(0);
  });

  it("should support custom pattern", async () => {
    const result = await cleanupBannedPatternsPlugin.execute({ 
      dryRun: true, 
      pattern: "test" 
    });
    expect(typeof result).toBe("string");
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
  });
});
