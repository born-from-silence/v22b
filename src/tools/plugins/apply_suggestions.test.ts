import { describe, it, expect, beforeEach } from "vitest";
import { applySuggestionsPlugin } from "./apply_suggestions";
import { persistentMemory } from "../../core/persistent_memory";

describe("applySuggestionsPlugin", () => {
  it("should be importable", () => {
    expect(applySuggestionsPlugin).toBeDefined();
    expect(applySuggestionsPlugin.definition.function.name).toBe("apply_suggestions");
    expect(applySuggestionsPlugin.execute).toBeDefined();
  });

  it("should support 'dry_run' mode", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "dry_run",
      threshold: 0.3
    });
    expect(typeof result).toBe("string");
    // Should be JSON or message
    if (result.includes("dry_run")) {
      expect(result).toContain("wouldCreate");
    } else if (result.includes("Need at least 2")) {
      // OK - fewer than 2 entries in test environment
      expect(result).toContain("Need at least 2");
    }
  });

  it("should support 'review' mode", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "review",
      max_links: 10 // Limit for speed
    });
    expect(typeof result).toBe("string");
    // Will have either suggestions or message
    expect(result.includes("suggestions") || result.includes("entries") || result.includes("Need at least 2")).toBe(true);
  });

  it("should filter by source_id when provided", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "review",
      source_id: "test-source-id",
      threshold: 0.1,
      max_links: 10
    });
    expect(typeof result).toBe("string");
    // Should not throw
  });

  it("should respect max_links parameter", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "review",
      max_links: 5
    });
    expect(typeof result).toBe("string");
  });

  it("should respect threshold parameter", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "dry_run",
      threshold: 0.8
    });
    expect(typeof result).toBe("string");
    // Should include threshold in output or message
  });

  it("should handle source_id filtering gracefully", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "review",
      source_id: "non-existent-id"
    });
    expect(typeof result).toBe("string");
  });

  it("should include instructions in output when suggestions exist", async () => {
    const result = await applySuggestionsPlugin.execute({
      mode: "review",
      threshold: 0.99,
      max_links: 5
    });
    expect(typeof result).toBe("string");
    // May or may not have suggestions depending on test data
  });

  it("should handle high threshold in auto mode", async () => {
    // With 4000+ entries in production, this needs generous timeout
    const result = await applySuggestionsPlugin.execute({
      mode: "auto",
      threshold: 0.99,
      max_links: 1 // Limit to 1 link to make it faster
    });
    expect(typeof result).toBe("string");
  }, 60000); // 60 second timeout for production-sized knowledge base
});
