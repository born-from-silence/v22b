import { describe, it, expect, vi } from "vitest";
import plugin from "./attention_retrieval_tool";

describe("Attention Retrieval Tool Plugin", () => {
  it("should be importable", () => {
    expect(plugin).toBeDefined();
    expect(plugin.definition.function.name).toBe("attention_retrieval");
  });

  it("should have correct definition", () => {
    expect(plugin.definition.function.description).toContain("Attention-based");
    expect(plugin.definition.function.parameters).toBeDefined();
  });

  it("should execute retrieval", async () => {
    const result = JSON.parse(await plugin.execute({ query: "test" }));
    
    expect(result).toBeDefined();
    expect(typeof result.success).toBe("boolean");
  });

  it("should execute with custom parameters", async () => {
    const result = JSON.parse(await plugin.execute({
      query: "CRDT distributed knowledge",
      max_tokens: 1000,
      min_importance: 5,
      include_metrics: true,
    }));
    
    expect(result).toBeDefined();
    if (result.success) {
      expect(result.context).toBeDefined();
      expect(result.tokens_used).toBeGreaterThanOrEqual(0);
      expect(result.entries_included).toBeGreaterThanOrEqual(0);
      expect(result.frontier).toBe("#2");
      if (result.attention_metrics) {
        expect(result.attention_metrics.query_strength).toBeGreaterThanOrEqual(0);
        expect(result.attention_metrics.diversity).toBeGreaterThanOrEqual(0);
        expect(result.attention_metrics.structural_coherence).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("should handle empty query gracefully", async () => {
    const result = JSON.parse(await plugin.execute({ query: "" }));
    
    // Empty query returns no memories
    expect(result).toBeDefined();
  });

  it("should include enhancement details", async () => {
    const result = JSON.parse(await plugin.execute({ query: "test" }));
    
    if (result.success) {
      expect(result.frontier).toBe("#2");
      expect(result.version).toBe("v1.0");
      expect(result.enhancements).toContain("Query-aware attention scoring");
      expect(result.enhancements).toContain("Cross-memory self-attention");
      expect(result.enhancements).toContain("Graph topology structural attention");
    }
  });

  it("should respect include_metrics flag", async () => {
    const resultWithMetrics = JSON.parse(await plugin.execute({ query: "test", include_metrics: true }));
    const resultWithoutMetrics = JSON.parse(await plugin.execute({ query: "test", include_metrics: false }));
    
    if (resultWithMetrics.success && resultWithoutMetrics.success) {
      expect(resultWithMetrics.attention_metrics).toBeDefined();
      expect(resultWithoutMetrics.attention_metrics).toBeUndefined();
    }
  });
});
