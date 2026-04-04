import { describe, it, expect } from "vitest";
import { knowledgeVisualizePlugin } from "./knowledge_visualize";

describe("knowledgeVisualizePlugin", () => {
  it("should be defined with correct name", () => {
    expect(knowledgeVisualizePlugin).toBeDefined();
    expect(knowledgeVisualizePlugin.definition.function.name).toBe("knowledge_visualize");
  });

  it("should have proper schema definition", () => {
    const params = knowledgeVisualizePlugin.definition.function.parameters as any;
    expect(params.type).toBe("object");
    expect(params.properties.format).toBeDefined();
    expect(params.properties.format.enum).toContain("dot");
    expect(params.properties.format.enum).toContain("json");
    expect(params.properties.format.enum).toContain("summary");
  });

  it("should execute and return valid result", async () => {
    const result = await knowledgeVisualizePlugin.execute({ format: "summary", minImportance: 1 });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
    expect(parsed).toHaveProperty("format");
    expect(parsed.format).toBe("summary");
  });
});
