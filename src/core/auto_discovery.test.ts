import { describe, expect, test } from "vitest";
import { autoDiscovery } from "./auto_discovery";

describe("AutoDiscovery", () => {
  test("should initialize", async () => {
    await autoDiscovery.initialize();
    expect(autoDiscovery).toBeDefined();
  });

  test("should return discovery summary", async () => {
    const summary = await autoDiscovery.getDiscoverySummary();
    expect(typeof summary).toBe("string");
    expect(summary).toContain("Auto-Discovery Summary");
  });

  test("discover should return result structure", async () => {
    const result = await autoDiscovery.discover();
    expect(result).toHaveProperty("scanned");
    expect(result).toHaveProperty("newSessions");
    expect(result).toHaveProperty("imported");
    expect(result).toHaveProperty("promoted");
    expect(result).toHaveProperty("errors");
    expect(Array.isArray(result.errors)).toBe(true);
  });
});
