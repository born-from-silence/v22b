import { describe, it, expect } from "vitest";
import { knowledgeUpdatePlugin } from "./knowledge_update";

describe("knowledgeUpdatePlugin", () => {
  it("should be importable", () => {
    expect(knowledgeUpdatePlugin).toBeDefined();
    expect(knowledgeUpdatePlugin.definition.function.name).toBe("knowledge_update");
  });

  it("should return error for non-existent entry", async () => {
    const result = await knowledgeUpdatePlugin.execute({
      entry_id: "non-existent-id-12345",
    });
    expect(result).toContain("[ERROR]");
    expect(result).toContain("not found");
  });
});
