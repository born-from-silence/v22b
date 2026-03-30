import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { knowledgeAnalyticsPlugin } from "./knowledge_analytics";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

describe("knowledgeAnalyticsPlugin", () => {
  const testDir = path.join(os.tmpdir(), `analytics-test-${Date.now()}`);
  const dataDir = path.join(testDir, "data");
  
  beforeAll(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    process.chdir(testDir);
  });
  
  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("should be importable", () => {
    expect(knowledgeAnalyticsPlugin).toBeDefined();
    expect(knowledgeAnalyticsPlugin.definition).toBeDefined();
    expect(knowledgeAnalyticsPlugin.execute).toBeDefined();
  });

  it("should return stats with empty graph", async () => {
    const result = await knowledgeAnalyticsPlugin.execute({ metric: "stats" });
    expect(result).toContain("Graph Statistics");
    expect(result).toContain("Total nodes");
    expect(result).toContain("Total links");
  });

  it("should return centrality with empty graph", async () => {
    const result = await knowledgeAnalyticsPlugin.execute({ metric: "centrality" });
    expect(result).toContain("Centrality");
    expect(result).toContain("Rank");
    expect(result).toContain("Node ID");
  });

  it("should accept top_n parameter", async () => {
    const result = await knowledgeAnalyticsPlugin.execute({ metric: "centrality", top_n: 5 });
    expect(result).toContain("Top 5");
  });

  it("should handle missing metric parameter", async () => {
    const result = await knowledgeAnalyticsPlugin.execute({});
    expect(result).toContain("Graph Statistics");
  });

  it("should have correct tool name in definition", () => {
    const def = knowledgeAnalyticsPlugin.definition.function as any;
    expect(def.name).toBe("knowledge_analytics");
    expect(def.description).toContain("centrality");
  });
});
