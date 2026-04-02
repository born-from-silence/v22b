import { describe, it, expect, vi, beforeEach } from "vitest";
import { tokenAwareRetrievalV2Plugin } from "./token_aware_retrieval_v2";

describe("tokenAwareRetrievalV2Plugin", () => {
  it("should be importable", () => {
    expect(tokenAwareRetrievalV2Plugin).toBeDefined();
    expect(tokenAwareRetrievalV2Plugin.definition).toBeDefined();
    expect(tokenAwareRetrievalV2Plugin.execute).toBeDefined();
  });

  it("should have correct parameter schema structure", () => {
    const params = tokenAwareRetrievalV2Plugin.definition.function.parameters as any;
    expect(params).toBeDefined();
    expect(params.required).toContain("query");
    expect(params.properties.max_tokens).toBeDefined();
    expect(params.properties.min_importance).toBeDefined();
    expect(params.properties.optimize_attention).toBeDefined();
  });

  it("should perform v2 optimized retrieval with attention salience", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "knowledge graph connectivity",
      max_tokens: 1000,
      min_importance: 5,
      optimize_attention: true,
    });
    const parsed = JSON.parse(result);
    expect(parsed.version).toBe("v2_attention_optimized");
    expect(parsed.query).toBe("knowledge graph connectivity");
    expect(parsed.entriesIncluded).toBeGreaterThanOrEqual(0);
    expect(parsed.attentionCost).toBeDefined();
    expect(parsed.optimization).toBeDefined();
    expect(parsed.optimization.attention_cost_reduction).toBeDefined();
    expect(parsed.optimization.efficiency).toBeDefined();
    expect(parsed.metrics.avgRelevance).toBeGreaterThanOrEqual(0);
  });

  it("should fallback to v1 when optimize_attention is false", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "test query",
      max_tokens: 500,
      optimize_attention: false,
    });
    const parsed = JSON.parse(result);
    expect(parsed.version).toBe("v1_fallback");
    expect(parsed.query).toBe("test query");
    expect(parsed.optimized).toBe(false);
  });

  it("should handle queries gracefully", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "another test",
      max_tokens: 1000,
    });
    const parsed = JSON.parse(result);
    expect(parsed).toBeDefined();
    expect(parsed.query).toBe("another test");
  });

  it("should calculate attention cost correctly", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "test query",
      max_tokens: 100,
      optimize_attention: true,
    });
    const parsed = JSON.parse(result);
    if (parsed.tokensUsed) {
      const expectedCost = Math.pow(parsed.tokensUsed, 2);
      expect(parsed.attentionCost).toBe(expectedCost);
    }
  });

  it("should include efficiency metrics", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "knowledge graph",
      max_tokens: 2000,
      optimize_attention: true,
    });
    const parsed = JSON.parse(result);
    expect(parsed.metrics).toBeDefined();
    expect(parsed.metrics.avgRelevance).toBeGreaterThanOrEqual(0);
    expect(parsed.metrics.avgNovelty).toBeGreaterThanOrEqual(0);
  });

  it("should respect token budget", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "knowledge graph connectivity optimization tests",
      max_tokens: 500,
      optimize_attention: true,
    });
    const parsed = JSON.parse(result);
    expect(parsed.tokensUsed).toBeLessThanOrEqual(500);
  });

  it("should report salience-based results", async () => {
    const result = await tokenAwareRetrievalV2Plugin.execute({
      query: "memory persistence system",
      max_tokens: 2000,
      optimize_attention: true,
    });
    const parsed = JSON.parse(result);
    expect(parsed.optimization).toBeDefined();
    expect(parsed.optimization.salience_of_selected).toBeDefined();
    expect(parsed.context).toContain("salience");
  });
});
