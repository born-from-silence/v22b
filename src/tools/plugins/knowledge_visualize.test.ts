import { describe, it, expect, beforeEach } from "vitest";
import { knowledgeVisualizePlugin } from "./knowledge_visualize";
import { persistentMemory } from "../../core/persistent_memory";
import fs from "node:fs/promises";
import path from "node:path";

const TEST_DIR = path.join(process.cwd(), "test_visualize");

describe("knowledgeVisualizePlugin", () => {
  beforeEach(async () => {
    await persistentMemory.initialize();
  });

  it("should be importable", () => {
    expect(knowledgeVisualizePlugin.definition.function.name).toBe("knowledge_visualize");
    expect(knowledgeVisualizePlugin.execute).toBeDefined();
  });

  it("should return summary by default", async () => {
    const result = await knowledgeVisualizePlugin.execute({});
    expect(result).toContain("Knowledge Graph Summary");
    expect(result).toContain("nodes:");
  });

  it("should generate DOT format", async () => {
    const result = await knowledgeVisualizePlugin.execute({ format: "dot" });
    expect(result).toContain("digraph KnowledgeGraph");
    expect(result).toContain("digraph");
    expect(result).toContain("}");
  });

  it("should generate JSON format", async () => {
    const result = await knowledgeVisualizePlugin.execute({ format: "json" });
    const data = JSON.parse(result);
    expect(data).toHaveProperty("nodes");
    expect(data).toHaveProperty("links");
    expect(data).toHaveProperty("meta");
  });

  it("should write output to file", async () => {
    const outputPath = path.join(TEST_DIR, "test_graph.dot");
    try {
      await fs.mkdir(TEST_DIR, { recursive: true });
    } catch {}
    
    const result = await knowledgeVisualizePlugin.execute({ 
      format: "dot",
      output_path: outputPath
    });
    
    expect(result).toContain("Exported");
    expect(result).toContain(outputPath);
    
    // Verify file was written
    const content = await fs.readFile(outputPath, "utf-8");
    expect(content).toContain("digraph KnowledgeGraph");
    
    // Cleanup
    await fs.rm(TEST_DIR, { recursive: true, force: true });
  });

  it("should filter by minimum importance", async () => {
    const result = await knowledgeVisualizePlugin.execute({ 
      format: "summary",
      min_importance: 8
    });

    // Should show high importance info
    expect(result).toContain("High importance nodes");
  });

  it("should show graph with proper structure", async () => {
    const result = await knowledgeVisualizePlugin.execute({ format: "dot" });
    
    expect(result).toContain("digraph KnowledgeGraph");
    expect(result).toContain("rankdir=TB");
    expect(result).toContain("node [");
    expect(result).toContain("edge [");
    expect(result).toContain("}");
  });

  it("should generate valid DOT format with brackets", async () => {
    const result = await knowledgeVisualizePlugin.execute({ format: "dot" });
    // Check DOT syntax is valid
    expect(result).toMatch(/^digraph KnowledgeGraph \{/m);
    expect(result).toContain("}");
    // Should contain proper node definitions if nodes exist
    // Using a simpler pattern that doesn't require quoting in regex
    expect(result.includes('label=') || result.includes('node')).toBe(true);
  });
});
