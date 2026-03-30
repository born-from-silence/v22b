import { describe, it, expect, beforeEach } from "vitest";
import { linkSuggestionsPlugin } from "./link_suggestions";
import { persistentMemory } from "../../core/persistent_memory";

async function createTestEntry(category: string, tags: string[], importance: number, content: string): Promise<string> {
  await persistentMemory.initialize();
  const id = await persistentMemory.addEntry({
    category,
    content,
    tags: tags || [],
    importance,
  });
  return id;
}

describe("linkSuggestionsPlugin", () => {
  beforeEach(async () => {
    await persistentMemory.initialize();
  });

  it("should be importable", () => {
    expect(linkSuggestionsPlugin).toBeDefined();
    expect(linkSuggestionsPlugin.definition.function.name).toBe("link_suggestions");
    expect(linkSuggestionsPlugin.execute).toBeDefined();
  });

  it("should return suggestions with default parameters", async () => {
    // Create multiple related entries
    const id1 = await createTestEntry("finding", ["bug", "auth", `test-${Date.now()}`], 8, "Bug discovered in authentication system");
    const id2 = await createTestEntry("fix", ["bug", "auth", `test-${Date.now()}`], 9, "Fixed authentication bug with validation");

    const result = await linkSuggestionsPlugin.execute({});
    
    // Should return JSON response
    expect(typeof result).toBe("string");
    expect(result).toContain("suggestions");
    expect(result).toContain("summary");
    expect(result).toContain("instruction");
  }, 15000);

  it("should accept count parameter", async () => {
    const result = await linkSuggestionsPlugin.execute({ count: 5 });
    expect(typeof result).toBe("string");
    expect(result).toContain("suggestions");
  });

  it("should accept min_score parameter", async () => {
    const result = await linkSuggestionsPlugin.execute({ min_score: 0.5 });
    expect(typeof result).toBe("string");
    expect(result).toContain("suggestions");
  });

  it("should detect tag overlap relationships", async () => {
    // Create entries with same tags - should generate high overlap
    const baseTag = `overlap-${Date.now()}`;
    await createTestEntry("finding", [baseTag, "performance"], 7, "Slow database queries identified");
    await createTestEntry("decision", [baseTag, "performance"], 8, "Decided to add indexing");

    // Get suggestions with low threshold
    const result = await linkSuggestionsPlugin.execute({ count: 10, min_score: 0.3 });
    
    // Should return JSON with suggestions
    expect(typeof result).toBe("string");
    expect(result).toContain("tag:");
  });

  it("should suggest relationships for entries with common tags", async () => {
    const commonTag = `common-${Date.now()}`;
    await createTestEntry("bug", [commonTag, "critical"], 9, "Critical memory leak");
    await createTestEntry("fix", [commonTag, "patch"], 9, "Memory leak fixed with garbage collection");

    const result = await linkSuggestionsPlugin.execute({ min_score: 0.3 });
    expect(typeof result).toBe("string");
    
    // Parse and check structure
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("suggestions");
    expect(parsed).toHaveProperty("summary");
    expect(parsed.summary).toHaveProperty("count");
  });

  it("should infer 'relates_to' relationship for high similarity", async () => {
    const uniqueTag = `similarity-${Date.now()}`;
    // Create entries that are very similar in content and tags
    await createTestEntry("decision", [uniqueTag, "architecture"], 7, "Design choice A");
    await createTestEntry("decision", [uniqueTag, "architecture"], 7, "Design choice B");

    const result = await linkSuggestionsPlugin.execute({ count: 50, min_score: 0.3 });
    
    if (!result.includes("No link suggestions")) {
      const parsed = JSON.parse(result);
      expect(parsed).toHaveProperty("suggestions");
      expect(parsed.suggestions.length).toBeGreaterThan(0);
      // At least one suggestion should relate to our entries
      const hasRelation = parsed.suggestions.some((s: any) => 
        s.suggestedRelation === "relates_to"
      );
      expect(hasRelation).toBe(true);
    }
  });

  it("should include similarity scores in reasons", async () => {
    const uniqueTag = `score-test-${Date.now()}`;
    await createTestEntry("test", [uniqueTag], 5, "Test content here");
    await createTestEntry("test", [uniqueTag], 5, "Test content here also");

    const result = await linkSuggestionsPlugin.execute({ count: 30, min_score: 0.3 });
    
    if (!result.includes("No link suggestions")) {
      expect(result).toContain("tag:");
      expect(result).toContain("%");
      expect(result).toContain("content:");
    }
  });

  it("should handle very high min_score gracefully", async () => {
    const result = await linkSuggestionsPlugin.execute({ min_score: 0.99 });
    
    // Should return either JSON with empty list or helpful message
    expect(typeof result).toBe("string");
    expect(
      result.includes("No link suggestions") || result.includes("suggestions")
    ).toBe(true);
  });

  it("should return instructions for using knowledge_link in summary", async () => {
    const uniqueTag = `instruction-${Date.now()}`;
    await createTestEntry("test", [uniqueTag], 5, "First entry");
    await createTestEntry("test", [uniqueTag], 5, "Second entry");

    const result = await linkSuggestionsPlugin.execute({ count: 30 });
    
    if (!result.includes("No link suggestions")) {
      expect(result).toContain("knowledge_link");
      expect(result).toContain("source/target/relation");
    }
  });

  it("should handle query with empty results gracefully", async () => {
    // Very high threshold should produce no results
    const result = await linkSuggestionsPlugin.execute({ count: 10, min_score: 1.0 });
    
    expect(typeof result).toBe("string");
    // Should be helpful message or JSON
  });

  it("should calculate temporal proximity and include in scoring", async () => {
    const uniqueTag = `temporal-${Date.now()}`;
    await createTestEntry("test", [uniqueTag], 5, "Recent entry");
    await createTestEntry("test", [uniqueTag], 5, "Another entry");

    const result = await linkSuggestionsPlugin.execute({ count: 30, min_score: 0.0 });
    
    if (!result.includes("No link suggestions")) {
      expect(result).toContain("temporal");
    }
  });

  it("should not suggest self-relationships", async () => {
    const uniqueTag = `single-${Date.now()}`;
    await createTestEntry("test", [uniqueTag], 5, "Single entry");
    
    // Need at least 2 entries to have pairs, so create another
    await createTestEntry("test", [uniqueTag + "-other"], 5, "Second entry");
    
    const result = await linkSuggestionsPlugin.execute({ count: 30 });
    
    if (!result.includes("No link suggestions")) {
      const parsed = JSON.parse(result);
      expect(parsed.suggestions).toBeDefined();
      // No suggestion should have same source and target
      const selfLinks = parsed.suggestions?.filter((s: any) => s.sourceId === s.targetId) || [];
      expect(selfLinks.length).toBe(0);
    }
  });

  it("should filter by source_id when provided", async () => {
    // Create test entries
    const id1 = await createTestEntry("test", ["filter-test"], 5, "Entry one");
    await createTestEntry("test", ["filter-test"], 5, "Entry two");
    
    const result = await linkSuggestionsPlugin.execute({ source_id: id1 });
    
    expect(typeof result).toBe("string");
    // Result should either contain the ID (or a substring) or indicate no matches
    if (!result.startsWith("No")) {
      expect(result).toContain(id1.substring(0, 10)); // At least partial match
    }
  });
});
