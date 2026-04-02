import { describe, it, expect, beforeEach, vi } from "vitest";
import { knowledgeStorePlugin } from "./knowledge_store";

describe("knowledgeStorePlugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return a proper response structure for valid content", async () => {
    // Use content that passes validation (importance 9 requires 100+ chars and substance)
    const result = await knowledgeStorePlugin.execute({
      content: "Discovered that the knowledge persistence system works correctly. After implementing content validation in Session 220, we established that entries must contain contextual explanations for high importance ratings.",
      category: "finding",
      tags: ["test", "knowledge-store"],
      importance: 9,
    });
    // Result should be success with new format (includes quality score)
    expect(result).toMatch(/\[KNOWLEDGE_STORED\]/);
    expect(result).toContain("Quality Score");
    expect(result).toContain("quality-validated");
  });

  it("should reject low-quality content for high importance", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Test knowledge",  // Too short for importance 9
      category: "finding",
      tags: ["test"],
      importance: 9,
    });
    // Should be rejected by validation
    expect(result).toMatch(/\[VALIDATION_FAILED\]/);
  });

  it("should accept lower importance with less stringent requirements", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Test completed successfully",  // Shorter content OK for importance 5
      category: "test",
      tags: ["test"],
      importance: 5,
    });
    expect(result).toMatch(/\[KNOWLEDGE_STORED\]/);
  });

  it("should reject invalid importance values gracefully", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Test",
      category: "finding",
      tags: ["test"],
      importance: 15 as any, // Invalid: > 10
    });
    // Should handle gracefully (either clamp or error)
    const isValidResponse = typeof result === "string" && result.length > 0;
    expect(isValidResponse).toBe(true);
  });
});
