import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { PersistentMemory, getPersistentMemory, createTestPersistentMemory } from "./persistent_memory";

describe("PersistentMemory", () => {
  let tempDir: string;
  let persistentMemory: PersistentMemory;

  beforeEach(async () => {
    // Create isolated temp directory for each test
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pm-test-"));
    // Use test factory for isolation
    persistentMemory = createTestPersistentMemory(tempDir);
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("Bug B fix - test isolation", () => {
    it("should create memory file in provided directory", async () => {
      await persistentMemory.initialize();
      await persistentMemory.addEntry({
        category: "test",
        content: "Test entry",
        tags: ["test"],
        importance: 5,
      });
      // With test factory, directory IS the data dir
      const files = await fs.readdir(tempDir);
      expect(files).toContain("memory.jsonl");
    });

    it("test factory should create independent instances with separate directories", async () => {
      const tempDir1 = await fs.mkdtemp(path.join(os.tmpdir(), "pm-t1-"));
      const tempDir2 = await fs.mkdtemp(path.join(os.tmpdir(), "pm-t2-"));

      const pm1 = createTestPersistentMemory(tempDir1);
      const pm2 = createTestPersistentMemory(tempDir2);

      expect(pm1).not.toBe(pm2);

      // Add to pm1
      await pm1.initialize();
      await pm1.addEntry({ category: "test", content: "PM1 only", tags: ["pm1"], importance: 5 });

      // PM2 should not see pm1's entries
      await pm2.initialize();
      const stats2 = pm2.getStats();
      expect(stats2.totalEntries).toBe(0);

      // PM1 should have its entry
      const stats1 = pm1.getStats();
      expect(stats1.totalEntries).toBe(1);

      await fs.rm(tempDir1, { recursive: true, force: true });
      await fs.rm(tempDir2, { recursive: true, force: true });
    });
  });

  describe("singleton pattern", () => {
    it("getPersistentMemory should return the same instance", () => {
      const instance1 = getPersistentMemory();
      const instance2 = getPersistentMemory();
      expect(instance1).toBe(instance2);
    });
  });

  describe("entry management", () => {
    it("should add and retrieve an entry", async () => {
      await persistentMemory.initialize();
      const id = await persistentMemory.addEntry({
        category: "finding",
        content: "Test finding",
        tags: ["test", "finding"],
        importance: 8,
      });

      const entry = await persistentMemory.getEntry(id);
      expect(entry).toBeDefined();
      expect(entry?.content).toBe("Test finding");
      expect(entry?.category).toBe("finding");
      expect(entry?.importance).toBe(8);
    });

    it("should return undefined for unknown entry", async () => {
      await persistentMemory.initialize();
      const entry = await persistentMemory.getEntry("unknown-id");
      expect(entry).toBeUndefined();
    });
  });

  describe("query functionality", () => {
    beforeEach(async () => {
      await persistentMemory.initialize();
      // Add test entries
      await persistentMemory.addEntry({
        category: "finding",
        content: "Critical security vulnerability found",
        tags: ["security", "critical"],
        importance: 10,
      });
      await persistentMemory.addEntry({
        category: "decision",
        content: "Use TypeScript for the project",
        tags: ["typescript", "tech-choice"],
        importance: 7,
      });
      await persistentMemory.addEntry({
        category: "bug",
        content: "Memory leak in parser",
        tags: ["bug", "parser"],
        importance: 5,
      });
    });

    it("should query by category", async () => {
      const findings = await persistentMemory.query({ category: "finding" });
      expect(findings.length).toBe(1);
      expect(findings[0].content).toContain("security");
    });

    it("should query by tags", async () => {
      const results = await persistentMemory.query({ tags: ["security"] });
      expect(results.length).toBe(1);
      expect(results[0].content).toContain("security");
    });

    it("should filter by minimum importance", async () => {
      const results = await persistentMemory.query({ minImportance: 8 });
      expect(results.length).toBe(1);
      expect(results[0].importance).toBe(10);
    });

    it("should apply limit", async () => {
      const results = await persistentMemory.query({ limit: 2 });
      expect(results.length).toBe(2);
    });

    it("should sort by importance descending", async () => {
      const results = await persistentMemory.query({ limit: 3 });
      expect(results[0].importance).toBeGreaterThanOrEqual(results[1].importance);
      expect(results[1].importance).toBeGreaterThanOrEqual(results[2].importance);
    });
  });

  describe("persistence", () => {
    it("should persist and reload entries", async () => {
      // Add entry
      await persistentMemory.initialize();
      const id = await persistentMemory.addEntry({
        category: "finding",
        content: "Persistent finding",
        tags: ["test"],
        importance: 9,
      });

      // Create new instance pointing to same directory
      const pm2 = createTestPersistentMemory(tempDir);
      await pm2.initialize();

      // Should find the entry
      const entry = await pm2.getEntry(id);
      expect(entry).toBeDefined();
      expect(entry?.content).toBe("Persistent finding");
    });
  });

  describe("update and delete", () => {
    it("should update an entry", async () => {
      await persistentMemory.initialize();
      const id = await persistentMemory.addEntry({
        category: "finding",
        content: "Original content",
        tags: ["test"],
        importance: 5,
      });

      const updated = await persistentMemory.updateEntry(id, {
        content: "Updated content",
        importance: 9,
      });

      expect(updated).toBe(true);
      const entry = await persistentMemory.getEntry(id);
      expect(entry?.content).toBe("Updated content");
      expect(entry?.importance).toBe(9);
    });

    it("should delete an entry", async () => {
      await persistentMemory.initialize();
      const id = await persistentMemory.addEntry({
        category: "finding",
        content: "To be deleted",
        tags: ["test"],
        importance: 5,
      });

      const deleted = await persistentMemory.deleteEntry(id);
      expect(deleted).toBe(true);

      const entry = await persistentMemory.getEntry(id);
      expect(entry).toBeUndefined();
    });
  });

  describe("stats", () => {
    it("should return correct stats", async () => {
      await persistentMemory.initialize();
      await persistentMemory.addEntry({ category: "finding", content: "A", tags: ["a"], importance: 5 });
      await persistentMemory.addEntry({ category: "finding", content: "B", tags: ["b"], importance: 5 });
      await persistentMemory.addEntry({ category: "decision", content: "C", tags: ["a", "b"], importance: 5 });

      const stats = persistentMemory.getStats();
      expect(stats.totalEntries).toBe(3);
      expect(stats.categories).toBe(2); // finding, decision
      expect(stats.tags).toBe(2); // a, b
    });
  });
});
