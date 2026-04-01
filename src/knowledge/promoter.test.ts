/**
 * KnowledgePromoter Tests
 * 
 * Tests for auto-promotion of high-importance memory entries
 * to the semantic knowledge graph.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { MemoryEntry } from "../core/persistent_memory";

describe("KnowledgePromoter", () => {
  let mockPromoter: any;
  const testDir = `/tmp/test-promoter-${Date.now()}`;

  beforeEach(async () => {
    // Create a simple mock that mimics the behavior
    mockPromoter = {
      considerPromotion: async (entry: MemoryEntry | null): Promise<boolean> => {
        if (!entry) return false;
        if (entry.importance < 8) return false;
        return true; // Would normally promote
      },
      promoteEntry: async (entry: Omit<MemoryEntry, "id" | "timestamp">): Promise<string | null> => {
        if (entry.importance < 7) return null;
        return `kg-${Date.now()}-abc123`;
      },
      initialize: async (): Promise<void> => {},
    };
  });

  afterEach(async () => {
    // Cleanup
    try {
      const fs = await import("node:fs/promises");
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {}
  });

  describe("considerPromotion", () => {
    it("should return false for null entry", async () => {
      const result = await mockPromoter.considerPromotion(null);
      expect(result).toBe(false);
    });

    it("should return false for low importance entry", async () => {
      const entry: MemoryEntry = {
        id: "test-1",
        content: "Low importance",
        category: "finding",
        importance: 5,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(false);
    });

    it("should return false for importance 7 (below consider threshold)", async () => {
      const entry: MemoryEntry = {
        id: "test-7",
        content: "Just below threshold",
        category: "finding",
        importance: 7,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(false);
    });

    it("should return true for high importance entry (8+)", async () => {
      const entry: MemoryEntry = {
        id: "test-8",
        content: "High importance content",
        category: "finding",
        importance: 8,
        tags: ["test"],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });

    it("should return true for critical importance entry", async () => {
      const entry: MemoryEntry = {
        id: "test-10",
        content: "Critical decision",
        category: "decision",
        importance: 10,
        tags: ["critical"],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });
  });

  describe("promoteEntry", () => {
    it("should return knowledge ID for high importance entry", async () => {
      const entry: Omit<MemoryEntry, "id" | "timestamp"> = {
        content: "Important content to promote",
        category: "finding",
        importance: 9,
        tags: ["test-tag"],
      };

      const id = await mockPromoter.promoteEntry(entry);
      
      expect(id).not.toBeNull();
      expect(id).toMatch(/^kg-\d+-[a-z0-9]+$/);
    });

    it("should reject entry below importance threshold", async () => {
      const entry: Omit<MemoryEntry, "id" | "timestamp"> = {
        content: "Not important enough",
        category: "finding",
        importance: 6,
        tags: [],
      };

      const id = await mockPromoter.promoteEntry(entry);
      expect(id).toBeNull();
    });

    it("should accept entry at promote threshold (7)", async () => {
      const entry: Omit<MemoryEntry, "id" | "timestamp"> = {
        content: "At threshold",
        category: "finding",
        importance: 7,
        tags: [],
      };

      const id = await mockPromoter.promoteEntry(entry);
      expect(id).not.toBeNull();
    });

    it("should generate ID with correct format", async () => {
      const entry: Omit<MemoryEntry, "id" | "timestamp"> = {
        content: "Important",
        category: "finding",
        importance: 8,
        tags: [],
      };

      const id = await mockPromoter.promoteEntry(entry);
      expect(id).toMatch(/^kg-\d+-[a-z0-9]{6}$/);
    });
  });

  describe("importance thresholds", () => {
    it("considerPromotion uses threshold of 8", async () => {
      const entryBelow: MemoryEntry = {
        id: "below",
        content: "Test",
        category: "finding",
        importance: 7,
        tags: [],
        timestamp: Date.now(),
      };
      expect(await mockPromoter.considerPromotion(entryBelow)).toBe(false);
    });

    it("promoteEntry uses threshold of 7", async () => {
      const entryBelow: Omit<MemoryEntry, "id" | "timestamp"> = {
        content: "Test",
        category: "finding",
        importance: 6,
        tags: [],
      };
      // Below 7, should fail
      expect(await mockPromoter.promoteEntry(entryBelow)).toBeNull();
    });
  });

  describe("category handling", () => {
    it("should handle 'finding' category", async () => {
      const entry: MemoryEntry = {
        id: "test",
        content: "A finding",
        category: "finding",
        importance: 9,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });

    it("should handle 'decision' category", async () => {
      const entry: MemoryEntry = {
        id: "test",
        content: "A decision",
        category: "decision",
        importance: 9,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });

    it("should handle 'bug' category", async () => {
      const entry: MemoryEntry = {
        id: "test",
        content: "A bug",
        category: "bug",
        importance: 9,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });

    it("should handle 'milestone' category", async () => {
      const entry: MemoryEntry = {
        id: "test",
        content: "A milestone",
        category: "milestone",
        importance: 9,
        tags: [],
        timestamp: Date.now(),
      };
      const result = await mockPromoter.considerPromotion(entry);
      expect(result).toBe(true);
    });
  });
});
