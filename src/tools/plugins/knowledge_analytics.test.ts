import { describe, it, expect } from "vitest";

describe("knowledgeAnalyticsPlugin", () => {
  it("should be importable", async () => {
    const { knowledgeAnalyticsPlugin } = await import("./knowledge_analytics");
    expect(knowledgeAnalyticsPlugin).toBeDefined();
  });

  it("should have complete definition", async () => {
    const { knowledgeAnalyticsPlugin } = await import("./knowledge_analytics");
    expect(knowledgeAnalyticsPlugin.definition.type).toBe("function");
    expect(knowledgeAnalyticsPlugin.definition.function?.name).toBe("knowledge_analytics");
  });

  it("should return stats with node storage coverage", async () => {
    const { knowledgeAnalyticsPlugin } = await import("./knowledge_analytics");
    const result = await knowledgeAnalyticsPlugin.execute({ metric: "stats" });
    expect(result).toContain("Distributed Knowledge Graph Analytics");
    expect(result).toContain("Total nodes in graph");
    expect(result).toContain("Total links:");
    expect(result).toContain("Local (memory.jsonl)");
    expect(result).toContain("Shared (cross-agent)");
    expect(result).toContain("Storage coverage");
  });

  it("should return centrality metrics", async () => {
    const { knowledgeAnalyticsPlugin } = await import("./knowledge_analytics");
    const result = await knowledgeAnalyticsPlugin.execute({ metric: "centrality", top_n: 5 });
    expect(result).toContain("Node Centrality");
    expect(result).toContain("Rank");
    expect(result).toContain("Node ID");
  });
});
