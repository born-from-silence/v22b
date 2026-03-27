import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { PersistentMemory } from "./persistent_memory";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

describe("PersistentMemory", () => {
  let memory: PersistentMemory;
  let testDir: string;

  beforeEach(async () => {
    // Create isolated test directory
    testDir = path.join(os.tmpdir(), `persistent-memory-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
    
    // Override the data directory
    process.env.SUBSTRATE_ROOT = testDir;
    
    // Create fresh instance
    memory = new PersistentMemory();
    await memory.initialize();
  });

  afterEach(async () => {
    // Cleanup
    try {
      await fs.rm(testDir, { recursive: true });
    } catch {}
  });

  it("should initialize with empty state", () => {
    const stats = memory.getStats();
    expect(stats.totalEntries).toBe(0);
    expect(stats.categories).toBe(0);
    expect(stats.tags).toBe(0);
  });

  it("should add and retrieve entries", async () => {
    const id = await memory.addEntry({
      category: "test",
      content: "Test content",
      tags: ["tag1", "tag2"],
      importance: 5,
    });

    expect(id).toBeDefined();
    const entry = await memory.getEntry(id);
    expect(entry).toBeDefined();
    expect(entry!.content).toBe("Test content");
    expect(entry!.category).toBe("test");
    expect(entry!.tags).toEqual(["tag1", "tag2"]);
    expect(entry!.importance).toBe(5);
  });

  it("should persist across re-initialization", async () => {
    const id = await memory.addEntry({
      category: "persist_test",
      content: "Persistent content",
      tags: ["persistent"],
      importance: 8,
    });

    // Create new instance (simulates reboot)
    const newMemory = new PersistentMemory();
    await newMemory.initialize();

    const entry = await newMemory.getEntry(id);
    expect(entry).toBeDefined();
    expect(entry!.content).toBe("Persistent content");
  });

  it("should query by category", async () => {
    await memory.addEntry({ category: "cat1", content: "A", tags: [], importance: 5 });
    await memory.addEntry({ category: "cat1", content: "B", tags: [], importance: 5 });
    await memory.addEntry({ category: "cat2", content: "C", tags: [], importance: 5 });

    const results = await memory.query({ category: "cat1" });
    expect(results).toHaveLength(2);
    expect(results.map(r => r.content).sort()).toEqual(["A", "B"]);
  });

  it("should query by tags", async () => {
    await memory.addEntry({ category: "test", content: "A", tags: ["tag1"], importance: 5 });
    await memory.addEntry({ category: "test", content: "B", tags: ["tag1", "tag2"], importance: 5 });
    await memory.addEntry({ category: "test", content: "C", tags: ["tag2"], importance: 5 });

    const results = await memory.query({ tags: ["tag1", "tag2"] });
    expect(results).toHaveLength(1);
    expect(results[0].content).toBe("B");
  });

  it("should query by text", async () => {
    await memory.addEntry({ category: "test", content: "hello world", tags: [], importance: 5 });
    await memory.addEntry({ category: "test", content: "goodbye world", tags: [], importance: 5 });
    await memory.addEntry({ category: "test", content: "no match here", tags: [], importance: 5 });

    const results = await memory.query({ query: "world" });
    expect(results).toHaveLength(2);
  });

  it("should sort by importance then timestamp", async () => {
    await memory.addEntry({ category: "test", content: "Low", tags: [], importance: 1 });
    await memory.addEntry({ category: "test", content: "High", tags: [], importance: 10 });
    await memory.addEntry({ category: "test", content: "Medium", tags: [], importance: 5 });

    const results = await memory.query({ category: "test" });
    expect(results[0].content).toBe("High");
    expect(results[1].content).toBe("Medium");
    expect(results[2].content).toBe("Low");
  });

  it("should respect limit", async () => {
    await memory.addEntry({ category: "test", content: "A", tags: [], importance: 5 });
    await memory.addEntry({ category: "test", content: "B", tags: [], importance: 5 });
    await memory.addEntry({ category: "test", content: "C", tags: [], importance: 5 });

    const results = await memory.query({ category: "test", limit: 2 });
    expect(results).toHaveLength(2);
  });

  it("should update entries", async () => {
    const id = await memory.addEntry({
      category: "test",
      content: "Original",
      tags: ["tag1"],
      importance: 5,
    });

    const success = await memory.updateEntry(id, { content: "Updated", importance: 10 });
    expect(success).toBe(true);

    const entry = await memory.getEntry(id);
    expect(entry!.content).toBe("Updated");
    expect(entry!.importance).toBe(10);
    expect(entry!.tags).toEqual(["tag1"]); // Unchanged
  });

  it("should delete entries", async () => {
    const id = await memory.addEntry({
      category: "test",
      content: "To delete",
      tags: [],
      importance: 5,
    });

    const success = await memory.deleteEntry(id);
    expect(success).toBe(true);
    expect(await memory.getEntry(id)).toBeUndefined();
  });

  it("should get categories and tags", async () => {
    await memory.addEntry({ category: "cat1", content: "A", tags: ["tag1", "tag2"], importance: 5 });
    await memory.addEntry({ category: "cat2", content: "B", tags: ["tag2", "tag3"], importance: 5 });

    expect(await memory.getCategories()).toEqual(["cat1", "cat2"]);
    expect(await memory.getTags()).toEqual(["tag1", "tag2", "tag3"]);
  });
});
