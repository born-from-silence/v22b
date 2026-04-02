import { describe, it, expect } from "vitest";
import { knowledgeCountPlugin } from "./knowledge_count";

describe("knowledgeCountPlugin", () => {
  it("should be importable", () => {
    expect(knowledgeCountPlugin).toBeDefined();
    expect(knowledgeCountPlugin.name).toBe("knowledge_count");
  });

  it("should count memories", async () => {
    const result = await knowledgeCountPlugin.execute({});
    expect(result.success).toBe(true);
    expect(result.counts).toBeDefined();
  });

  it("should return timestamp", async () => {
    const result = await knowledgeCountPlugin.execute({});
    expect(result.success).toBe(true);
    expect(result.timestamp).toBeGreaterThan(0);
  });
});
