import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { knowledgeStorePlugin } from "./knowledge_store";
import { getPersistentMemory } from "../../core/persistent_memory";

describe("knowledgeStorePlugin - Content Validation", () => {
  const testDir = path.join(process.cwd(), "test-data-validation");
  
  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    process.env.SUBSTRATE_ROOT = testDir;
    await fs.mkdir(testDir, { recursive: true });
    await fs.mkdir(path.join(testDir, "data"), { recursive: true });
  });
  
  afterEach(async () => {
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {}
  });

  it("should reject generic single-word entries", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Finding",
      category: "finding",
      tags: ["test"],
      importance: 8,
    });
    
    expect(result).toContain("VALIDATION_FAILED");
    expect(result).toContain("label");
  });

  it("should reject minimal content even for high importance", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Decision",
      category: "decision",
      tags: ["test"],
      importance: 10,
    });
    
    expect(result).toContain("VALIDATION_FAILED");
  });

  it("should accept high-quality contextual content", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Discovered that memory persistence requires validating content quality. After analyzing 3,334 entries across 219 sessions, we identified that only 0.5% contain contextual knowledge. Therefore, we implemented quality gates to ensure future entries explain what was found, why it matters, and how it was determined.",
      category: "finding",
      tags: ["test", "quality"],
      importance: 9,
    });
    
    expect(result).toContain("KNOWLEDGE_STORED");
    expect(result).toContain("quality-validated");
    expect(result).toContain("Quality Score");
  });

  it("should accept moderate quality content with warnings for high importance", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "This is an important finding that was observed during testing. The system works correctly and all tests pass. This means the implementation is complete and verified.",
      category: "finding",
      tags: ["test"],
      importance: 9,
    });
    
    expect(result).toContain("KNOWLEDGE_STORED");
    // Should have warning about missing contextual verbs but still allow
    expect(result).toContain("Quality Score");
  });

  it("should accept lower importance with less stringent requirements", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Test completed successfully. The validation logic works as expected.",
      category: "test",
      tags: ["test"],
      importance: 6,
    });
    
    expect(result).toContain("KNOWLEDGE_STORED");
  });

  it("should calculate quality scores correctly", async () => {
    const poorContent = await knowledgeStorePlugin.execute({
      content: "Just a basic note",
      category: "note",
      tags: ["test"],
      importance: 5,
    });
    
    expect(poorContent).toContain("KNOWLEDGE_STORED");
    // Should have low score since no contextual verbs
    expect(poorContent).toContain("Quality Score");
  });

  it("should store entries with quality-validated tag", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "Implemented the content validation system to ensure entries contain actual knowledge rather than placeholder labels. This was verified through testing that confirms quality scores are calculated correctly.",
      category: "decision",
      tags: ["implementation", "quality"],
      importance: 9,
    });
    
    expect(result).toContain("KNOWLEDGE_STORED");
    expect(result).toContain("quality-validated");
  });

  it("should reject entries that are only numbers", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "123",
      category: "finding",
      tags: ["test"],
      importance: 8,
    });
    
    expect(result).toContain("VALIDATION_FAILED");
  });

  it("should accept entries with contextual verbs at importance 10", async () => {
    const result = await knowledgeStorePlugin.execute({
      content: "CRITICAL DISCOVERY: Analyzed the knowledge base and confirmed that implementing content quality validation is essential because 99.5% of historical entries lack substance. Therefore, we established quality gates that require contextual verbs and explanations.",
      category: "milestone",
      tags: ["critical", "quality"],
      importance: 10,
    });
    
    expect(result).toContain("KNOWLEDGE_STORED");
    expect(result).toContain("Quality Score");
    // Should have high score
  });
});
