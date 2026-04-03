/**
 * Consolidate Knowledge Tool Tests
 * 
 * Enhancement Frontier #11 - Memory Consolidation System
 */

import { describe, it, expect } from "vitest";

// Import the tool to test it's loadable
const toolPromise = import("./consolidate_knowledge");

describe("Consolidate Knowledge Tool", () => {
  it("should load module successfully", async () => {
    const module = await toolPromise;
    expect(module.default).toBeDefined();
    expect(module.default.definition).toBeDefined();
    expect(module.default.execute).toBeDefined();
  });
  
  it("should have correct name and description", async () => {
    const module = await toolPromise;
    const tool = module.default;
    expect(tool.definition.function.name).toBe("consolidate_knowledge");
    expect(tool.definition.function.description).toContain("consolidate");
    expect(tool.definition.function.description).toContain("redundant");
  });
  
  it("should require action parameter", async () => {
    const module = await toolPromise;
    const params = module.default.definition.function.parameters as { required: string[] };
    expect(params.required).toContain("action");
  });
  
  describe("tool execution", () => {
    it("should return status successfully", async () => {
      const module = await toolPromise;
      const result = await module.default.execute({ action: "status" });
      const parsed = JSON.parse(result);
      expect(parsed.success).toBe(true);
      expect(parsed.status).toBe("ready");
    });
    
    it("should analyze knowledge base", async () => {
      const module = await toolPromise;
      const result = await module.default.execute({ 
        action: "analyze",
        threshold: 0.95
      });
      const parsed = JSON.parse(result);
      expect(parsed.success).toBe(true);
      expect(typeof parsed.entriesAnalyzed).toBe("number");
      expect(typeof parsed.clustersFound).toBe("number");
    });
    
    it("should preview consolidation", async () => {
      const module = await toolPromise;
      const result = await module.default.execute({ 
        action: "preview",
        threshold: 0.99
      });
      const parsed = JSON.parse(result);
      expect(parsed.success).toBe(true);
      expect(parsed.entriesAnalyzed).toBeGreaterThanOrEqual(0);
    });
    
    it("should provide execution plan", async () => {
      const module = await toolPromise;
      const result = await module.default.execute({ 
        action: "execute",
        threshold: 0.99
      });
      const parsed = JSON.parse(result);
      expect(parsed.success).toBe(true);
      expect(Array.isArray(parsed.clusters)).toBe(true);
      expect(parsed.estimatedReduction).toBeDefined();
    });
    
    it("should handle unknown action", async () => {
      const module = await toolPromise;
      const result = await module.default.execute({ 
        action: "unknown"
      });
      const parsed = JSON.parse(result);
      expect(parsed.success).toBe(false);
    });
  });
});
