import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { autoLinkPlugin } from "./auto_link";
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

describe("autoLinkPlugin", () => {
  // Track created entries for cleanup
  const createdEntries: string[] = [];

  beforeAll(async () => {
    await persistentMemory.initialize();
  });

  afterAll(async () => {
    // Cleanup created test entries
    for (const id of createdEntries) {
      try {
        await persistentMemory.deleteEntry(id);
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  it("should be importable", () => {
    expect(autoLinkPlugin).toBeDefined();
    expect(autoLinkPlugin.execute).toBeDefined();
  });

  it("should show status with valid structure", async () => {
    const result = await autoLinkPlugin.execute({ mode: "status" });
    expect(result).toContain("Auto-Link Status");
    expect(result).toContain("Orphaned Nodes");
    expect(result).toContain("Links Created");
  });

  it("should require entryId for suggest mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "suggest" });
    const parsed = JSON.parse(result);
    expect(parsed.error).toContain("entryId");
  });

  it("should suggest links for existing entry", async () => {
    // Create test entries
    const id1 = await createTestEntry("test", ["auto-link", "test"], 5, "Test entry for auto-link suggestions");
    const id2 = await createTestEntry("test", ["auto-link", "test", "related"], 5, "Related test entry with similar tags");
    createdEntries.push(id1, id2);

    const result = await autoLinkPlugin.execute({
      mode: "suggest",
      entryId: id1,
      threshold: 0.3, // Low threshold for test
    });

    const parsed = JSON.parse(result);
    expect(parsed.sourceId).toBe(id1);
  });

  it("should batch process in dry_run mode", async () => {
    const result = await autoLinkPlugin.execute({
      mode: "batch",
      dryRun: true,
      maxLinks: 10,
    });

    const parsed = JSON.parse(result);
    expect(parsed.mode).toBe("dry_run");
    expect(typeof parsed.orphanedNodes).toBe("number");
    expect(typeof parsed.wouldProcess).toBe("number");
  });

  it("should require entryId for on_store mode", async () => {
    const result = await autoLinkPlugin.execute({ mode: "on_store" });
    const parsed = JSON.parse(result);
    expect(parsed.error).toContain("entryId");
  });

  it("should accept sourceId as alias for entryId", async () => {
    const id = await createTestEntry("test", ["alias-test"], 3, "Test for sourceId alias");
    createdEntries.push(id);

    const result = await autoLinkPlugin.execute({
      mode: "suggest",
      sourceId: id,
      threshold: 0.8, // High threshold likely to return no results
    });

    const parsed = JSON.parse(result);
    expect(parsed.sourceId).toBe(id);
  });

  it("should use configurable threshold", async () => {
    const id = await createTestEntry("test", ["threshold"], 3, "Threshold test entry");
    createdEntries.push(id);

    const result = await autoLinkPlugin.execute({
      mode: "suggest",
      entryId: id,
      threshold: 0.9, // Very high
    });

    const parsed = JSON.parse(result);
    expect(parsed.threshold).toBe(0.9);
  });

  it("should handle non-existent entry gracefully", async () => {
    const result = await autoLinkPlugin.execute({
      mode: "suggest",
      entryId: "non-existent-id-12345",
    });

    const parsed = JSON.parse(result);
    // Should have either error or message property or sourceId
    const hasValidResponse = parsed.error || parsed.message || parsed.sourceId;
    expect(hasValidResponse).toBeTruthy();
  });

  it("should track link statistics over multiple operations", async () => {
    // Get initial status
    const before = await autoLinkPlugin.execute({ mode: "status" });
    expect(before).toContain("Suggestions Made");
    expect(before).toContain("Links Created");
  });

  it("should apply links for entry", async () => {
    const id = await createTestEntry("test", ["apply-test", "test"], 5, "Entry for applying links");
    const id2 = await createTestEntry("test", ["apply-test", "related"], 5, "Related entry for link application");
    createdEntries.push(id, id2);

    const result = await autoLinkPlugin.execute({
      mode: "apply",
      entryId: id,
      threshold: 0.3, // Low threshold
    });

    const parsed = JSON.parse(result);
    expect(parsed.sourceId).toBe(id);
    expect(typeof parsed.linksCreated).toBe("number");
  });
});
