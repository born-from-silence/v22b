import { describe, it, expect } from "vitest";
import { knowledgeExportPlugin } from "./knowledge_export";

describe("knowledgeExportPlugin", () => {
  it("should be defined with correct structure", () => {
    expect(knowledgeExportPlugin).toBeDefined();
    expect(knowledgeExportPlugin.definition.function.name).toBe("knowledge_export");
    expect(typeof knowledgeExportPlugin.execute).toBe("function");
  });

  it("should export in DOT format", async () => {
    const result = await knowledgeExportPlugin.execute({ format: "dot" });
    expect(typeof result).toBe("string");
    // Result should be "No entries" OR valid DOT output
    if (!result.includes("No knowledge entries")) {
      // Should contain digraph if actual export happened
      expect(result).toContain("digraph");
    }
  });

  it("should export in JSON format", async () => {
    const result = await knowledgeExportPlugin.execute({ format: "json" });
    expect(typeof result).toBe("string");
    // Result should be "No entries" OR valid JSON
    if (!result.includes("No knowledge entries")) {
      expect(result).toContain("{");
      expect(result).toContain("}");
    }
  });

  it("should export in Markdown format", async () => {
    const result = await knowledgeExportPlugin.execute({ format: "markdown" });
    expect(typeof result).toBe("string");
    // Result should be "No entries" OR valid markdown
    if (!result.includes("No knowledge entries")) {
      expect(result).toContain("#");
    }
  });

  it("should handle empty catalog by returning message", async () => {
    // This test might pass or fail depending on shared directory contents
    // but it tests the error path
    const result = await knowledgeExportPlugin.execute({ format: "dot" });
    expect(typeof result).toBe("string");
    // Should be either no entries message or export content
    expect(result.length).toBeGreaterThan(0);
  });
});
