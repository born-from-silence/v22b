import { describe, it, expect, beforeEach } from "vitest";
import { usageAnalytics } from "../../knowledge/usage-analytics";
import { knowledgeAccessAnalyticsPlugin } from "./knowledge_access_analytics";

describe("knowledgeAccessAnalyticsPlugin", () => {
  beforeEach(async () => {
    // Ensure fresh analytics state
    const { usageAnalytics } = await import("../../knowledge/usage-analytics");
    (usageAnalytics as any).events = [];
    (usageAnalytics as any).initialized = true;
  });

  it("should be importable", () => {
    expect(knowledgeAccessAnalyticsPlugin).toBeDefined();
    expect(knowledgeAccessAnalyticsPlugin.definition).toBeDefined();
    expect(knowledgeAccessAnalyticsPlugin.execute).toBeDefined();
  });

  it("should have correct name and description", () => {
    const def = knowledgeAccessAnalyticsPlugin.definition;
    expect(def.function.name).toBe("knowledge_access_analytics");
    expect(def.function.description).toContain("access patterns");
  });

  it("should require action parameter", () => {
    const params = knowledgeAccessAnalyticsPlugin.definition.function.parameters as any;
    expect(params.required).toContain("action");
    expect(params.properties.action.enum).toEqual([
      "heatmap",
      "hot_entries",
      "lifecycle",
      "query_patterns",
    ]);
  });

  describe("heatmap action", () => {
    it("should return empty heatmap when no data", async () => {
      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "heatmap",
      });
      expect(result).toContain("KNOWLEDGE HEAT MAP");
      expect(result).toContain("Total Tracked Entries: 0");
    });

    it("should categorize tracked entries", async () => {
      const { usageAnalytics } = await import("../../knowledge/usage-analytics");
      
      // Create hot entry
      for (let i = 0; i < 12; i++) {
        await usageAnalytics.trackAccess("hot-id", `query-${i}`, 1);
      }
      // Create warm entry
      for (let i = 0; i < 5; i++) {
        await usageAnalytics.trackAccess("warm-id", `query-${i}`, 1);
      }
      // Create cold entry
      await usageAnalytics.trackAccess("cold-id", "query", 1);

      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "heatmap",
      });

      expect(result).toContain("hot-id");
      expect(result).toContain("warm-id");
      expect(result).toContain("cold-id");
    });
  });

  describe("hot_entries action", () => {
    it("should show hot entries with threshold", async () => {
      const { usageAnalytics } = await import("../../knowledge/usage-analytics");
      
      for (let i = 0; i < 10; i++) {
        await usageAnalytics.trackAccess("popular-entry", `q${i}`, 1);
      }

      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "hot_entries",
        threshold: 5,
      });

      expect(result).toContain("popular-entry");
      expect(result).toContain("10 accesses");
    });

    it("should respect limit parameter", async () => {
      // Create 5 hot entries
      for (let e = 0; e < 5; e++) {
        for (let i = 0; i < 10; i++) {
          await usageAnalytics.trackAccess(`entry-${e}`, `q${i}`, 1);
        }
      }

      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "hot_entries",
        limit: 3,
      });

      // Should show first 3 only
      expect(result).toContain("entry-0");
      expect(result).toContain("entry-1");
      expect(result).toContain("entry-2");
      expect(result).toContain("and 2 more entries");
    });
  });

  describe("query_patterns action", () => {
    it("should analyze query terms", async () => {
      const { usageAnalytics } = await import("../../knowledge/usage-analytics");
      
      await usageAnalytics.trackAccess("entry-1", "find test results", 1);
      await usageAnalytics.trackAccess("entry-2", "find memory data", 1);

      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "query_patterns",
      });

      expect(result).toContain("test");
      expect(result).toContain("find");
    });

    it("should return empty message when no patterns", async () => {
      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "query_patterns",
      });

      expect(result).toContain("No query patterns recorded");
    });
  });

  describe("lifecycle action", () => {
    it("should show lifecycle distribution", async () => {
      const result = await knowledgeAccessAnalyticsPlugin.execute({
        action: "lifecycle",
      });

      expect(result).toContain("ACTIVE");
      expect(result).toContain("LAPSE");
      expect(result).toContain("COLD");
    });
  });

  it("should reject unknown action", async () => {
    const result = await knowledgeAccessAnalyticsPlugin.execute({
      action: "unknown_action",
    });

    expect(result).toContain("ERROR");
    expect(result).toContain("Unknown action");
  });
});
