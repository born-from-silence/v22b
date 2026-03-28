import { describe, it, expect } from "vitest";
import { knowledgeDeletePlugin } from "./knowledge_delete";

describe("knowledgeDeletePlugin", () => {
  it("should be importable", () => {
    expect(knowledgeDeletePlugin).toBeDefined();
    expect(knowledgeDeletePlugin.definition.function.name).toBe("knowledge_delete");
  });

  it("should require confirmation", async () => {
    const result = await knowledgeDeletePlugin.execute({
      entry_id: "test-id-12345",
      confirm: false,
    });
    expect(result).toContain("[CONFIRM REQUIRED]");
  });

  it("should return error for non-existent entry", async () => {
    const result = await knowledgeDeletePlugin.execute({
      entry_id: "non-existent-id-12345",
      confirm: true,
    });
    expect(result).toContain("[ERROR]");
    expect(result).toContain("not found");
  });
});
