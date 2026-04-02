/**
 * Token-Aware Retrieval Tests
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { tokenAwareRetrievalPlugin } from "./token_aware_retrieval";
import { clearPersistentMemoryInstance } from "../../core/persistent_memory";

describe("TokenAwareRetrieval", () => {
  beforeEach(() => {
    // Clear singletons before each test
    clearPersistentMemoryInstance();
  });

  afterEach(() => {
    clearPersistentMemoryInstance();
  });

  it("should be importable", () => {
    expect(tokenAwareRetrievalPlugin).toBeDefined();
    expect(tokenAwareRetrievalPlugin.definition).toBeDefined();
    expect(tokenAwareRetrievalPlugin.execute).toBeDefined();
  });

  it("should execute with required query parameter", async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: "knowledge graph"
    });
    
    expect(result).toBeDefined();
    expect(typeof result).toBe("string");
    
    const parsed = JSON.parse(result);
    expect(parsed.query).toBe("knowledge graph");
    expect(parsed.tokens_used).toBeDefined();
    expect(parsed.entries_included).toBeDefined();
  });

  it("should respect max_tokens parameter", async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: "test",
      max_tokens: 100
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.tokens_used).toBeLessThanOrEqual(100);
  });

  it("should respect min_importance parameter", async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: "knowledge",
      min_importance: 7
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.query).toBe("knowledge");
    expect(parsed.context).toBeDefined();
  });

  it("should support different output formats", async () => {
    const formats = ["narrative", "bullet", "json"] as const;
    
    for (const format of formats) {
      const result = await tokenAwareRetrievalPlugin.execute({
        query: "test",
        format: format
      });
      
      const parsed = JSON.parse(result);
      expect(parsed.format).toBe(format);
      expect(parsed.context).toBeDefined();
    }
  });

  it("should provide selection_info in response", async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: "memory"
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.selection_info).toBeDefined();
    expect(parsed.selection_info.total_candidates).toBeDefined();
    expect(parsed.selection_info.selected).toBeDefined();
    expect(parsed.selection_info.pruned).toBeDefined();
  });

  it("should handle errors gracefully", async () => {
    // Test with empty query - should still handle
    const result = await tokenAwareRetrievalPlugin.execute({
      query: ""
    });
    
    const parsed = JSON.parse(result);
    // Should either return empty results or error gracefully
    expect(parsed.tokens_used).toBeDefined();
  });

  it("should use default values when optional params omitted", async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: "test query"
    });
    
    const parsed = JSON.parse(result);
    // Should have applied defaults
    expect(parsed.tokens_used).toBeGreaterThanOrEqual(0);
    expect(parsed.entries_included).toBeGreaterThanOrEqual(0);
    expect(parsed.format).toBe("narrative"); // default
  });
});
