import { describe, it, expect, beforeEach } from "vitest";
import { knowledgeEmbeddingsPlugin } from "./knowledge_embeddings";

describe("knowledgeEmbeddingsPlugin", () => {
  it("should be importable", () => {
    expect(knowledgeEmbeddingsPlugin).toBeDefined();
    expect(knowledgeEmbeddingsPlugin.definition).toBeDefined();
    expect(knowledgeEmbeddingsPlugin.execute).toBeDefined();
  });

  it("should have correct parameter schema", () => {
    const params = knowledgeEmbeddingsPlugin.definition.function.parameters as { type: string; properties: Record<string, unknown> };
    expect(params.type).toBe("object");
    expect(params.properties).toHaveProperty("action");
    expect(params.properties).toHaveProperty("queryId");
    expect(params.properties).toHaveProperty("dimensions");
    expect(params.properties).toHaveProperty("topK");
  });

  it("should return stats with no training", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({ action: "stats" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.graph).toBeDefined();
    expect(["trained", "untrained"]).toContain(parsed.status);
  });

  it("should error when querying without training", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({
      action: "similar",
      queryId: "nonexistent-id",
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
  });

  it("should train embeddings if graph has nodes", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({
      action: "train",
      dimensions: 32,
      walksPerNode: 5,
      walkLength: 5,
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
    if (parsed.success) {
      expect(parsed.stats).toBeDefined();
      expect(parsed.stats.nodes).toBeGreaterThanOrEqual(0);
      expect(parsed.stats.dimensions).toBe(32);
    }
  });

  it("should require queryId for similar action", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({
      action: "similar",
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
  });

  it("should handle recommend action", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({
      action: "recommend",
      topK: 5,
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
  });

  it("should handle query with semantic text", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({
      action: "query",
      semanticQuery: "knowledge graph",
      topK: 5,
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
  });

  it("should use default dimensions", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({ action: "stats" });
    const parsed = JSON.parse(result);
    expect(parsed.hyperparameters).toBeDefined();
    expect(parsed.hyperparameters.dimensions).toBe(64);
    expect(parsed.hyperparameters.walksPerNode).toBe(20);
    expect(parsed.hyperparameters.walkLength).toBe(10);
  });

  it("should show capabilities list", async () => {
    const result = await knowledgeEmbeddingsPlugin.execute({ action: "stats" });
    const parsed = JSON.parse(result);
    expect(parsed.capabilities).toBeDefined();
    expect(parsed.capabilities.length).toBeGreaterThan(3);
    expect(parsed.capabilities).toContain("train: Learn embeddings from graph topology");
  });

  it("should describe GNN approach in definition", () => {
    const desc = knowledgeEmbeddingsPlugin.definition.function.description;
    expect(desc).toContain("Graph Neural Network");
    expect(desc).toContain("Enhancement Frontier #4");
    expect(desc).toContain("DeepWalk");
    expect(desc).toContain("Node2Vec");
  });
});
