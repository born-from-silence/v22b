/**
 * Consolidate Knowledge Tool Tests
 * 
 * Enhancement Frontier #11 - Memory Consolidation System
 */

import { describe, it, expect } from "vitest";
import consolidateKnowledge from "./consolidate_knowledge";

describe("Consolidate Knowledge Tool", () => {
  it("should be importable as module default", () => {
    expect(consolidateKnowledge).toBeDefined();
    expect(consolidateKnowledge.definition.function.name).toBe("consolidate_knowledge");
    expect(typeof consolidateKnowledge.execute).toBe("function");
  });
  
  it("should require action parameter", () => {
    const params = consolidateKnowledge.definition.function.parameters as { required: string[] };
    expect(params.required).toContain("action");
  });
  
  it("should have correct parameter schema", () => {
    const props = (consolidateKnowledge.definition.function.parameters as { properties: Record<string, unknown> }).properties;
    expect(props.action).toBeDefined();
    expect(props.threshold).toBeDefined();
    expect(props.maxClusters).toBeDefined();
  });
  
  it("should have correct name and description", () => {
    expect(consolidateKnowledge.definition.function.name).toBe("consolidate_knowledge");
    expect(consolidateKnowledge.definition.function.description).toContain("consolidate");
    expect(consolidateKnowledge.definition.function.description).toContain("redundant");
  });
});
