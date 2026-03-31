import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { semanticCleanupPlugin } from "./semantic_cleanup";

describe("semanticCleanupPlugin", () => {
  it("should be importable", () => {
    expect(semanticCleanupPlugin).toBeDefined();
    expect(semanticCleanupPlugin.name).toBe("semantic_cleanup");
  });

  it("should return stats in dry run mode", async () => {
    const result = await semanticCleanupPlugin.handler({
      dryRun: true,
      minContentLength: 50
    });
    
    expect(result.content).toBeDefined();
    const parsed = JSON.parse(result.content);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.stats).toBeDefined();
  });
});
