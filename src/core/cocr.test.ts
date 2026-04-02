import { describe, it, expect, beforeEach } from "vitest";
import {
  cosineSimilarity,
  textToEmbedding,
  CoverageOptimizedReconstructor,
  type MemoryCoverage,
  type COCRConfig,
} from "./cocr";

describe("COCR", () => {
  describe("cosineSimilarity", () => {
    it("should return 1.0 for identical vectors", () => {
      const vec = [1, 2, 3];
      expect(cosineSimilarity(vec, vec)).toBe(1);
    });

    it("should return 0.0 for orthogonal vectors", () => {
      const a = [1, 0, 0];
      const b = [0, 1, 0];
      const similarity = cosineSimilarity(a, b);
      expect(similarity).toBe(0);
    });

    it("should return 0 for zero vectors", () => {
      const a = [0, 0, 0];
      const b = [1, 2, 3];
      expect(cosineSimilarity(a, b)).toBe(0);
    });

    it("should return 0 for empty vectors", () => {
      expect(cosineSimilarity([], [])).toBe(0);
    });

    it("should return 0 for vectors of different lengths", () => {
      expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
    });

    it("should return positive value for similar vectors", () => {
      const a = [1, 0, 0];
      const b = [0.9, 0.1, 0];
      expect(cosineSimilarity(a, b)).toBeGreaterThan(0);
    });
  });

  describe("textToEmbedding", () => {
    it("should return vector for non-empty text", () => {
      const embedding = textToEmbedding("hello world");
      expect(embedding.length).toBe(50);
    });

    it("should return consistent vector length", () => {
      const short = textToEmbedding("hi");
      const long = textToEmbedding("this is a longer text with more words");
      expect(short.length).toBe(50);
      expect(long.length).toBe(50);
    });

    it("should handle text with special characters", () => {
      const embedding = textToEmbedding("test!@#$%");
      expect(embedding.length).toBe(50);
    });

    it("should return padded vector for short text", () => {
      const embedding = textToEmbedding("a");
      const nonZeroCount = embedding.filter((v) => v !== 0).length;
      expect(nonZeroCount).toBeLessThanOrEqual(1);
    });
  });

  describe("CoverageOptimizedReconstructor", () => {
    let reconstructor: CoverageOptimizedReconstructor;

    beforeEach(() => {
      reconstructor = new CoverageOptimizedReconstructor();
    });

    describe("constructor", () => {
      it("should use default config", () => {
        const r = new CoverageOptimizedReconstructor();
        expect(r).toBeDefined();
      });

      it("should accept partial config", () => {
        const config: Partial<COCRConfig> = { lambda: 0.5 };
        const r = new CoverageOptimizedReconstructor(config);
        expect(r).toBeDefined();
      });
    });

    describe("selectOptimalMemories", () => {
      it("should return empty array for no memories", async () => {
        const result = await reconstructor.selectOptimalMemories([]);
        expect(result.selected).toHaveLength(0);
        expect(result.coverage).toBe(0);
      });

      it("should select memories respecting token budget", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "a".repeat(400), // ~100 tokens
            embedding: textToEmbedding("memory one"),
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "2",
            content: "b".repeat(400), // ~100 tokens
            embedding: textToEmbedding("memory two"),
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "3",
            content: "c".repeat(400), // ~100 tokens
            embedding: textToEmbedding("memory three"),
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.selectOptimalMemories(memories, 200); // 200 tokens budget
        expect(result.selected.length).toBeLessThanOrEqual(2);
      });

      it("should prefer higher importance memories", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "low",
            content: "low importance memory",
            embedding: textToEmbedding("low"),
            importance: 3, // Just at minImportance
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "high",
            content: "high importance memory that should be selected",
            embedding: textToEmbedding("high importance value"),
            importance: 9, // Highest
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "med",
            content: "medium importance memory",
            embedding: textToEmbedding("medium"),
            importance: 6,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.selectOptimalMemories(memories, 50);
        // With limited budget, should select highest importance
        const highEntry = result.selected.find((m) => m.entryId === "high");
        expect(highEntry).toBeDefined();
      });

      it("should filter memories below minImportance", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "low",
            content: "very low",
            embedding: textToEmbedding("low"),
            importance: 1,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "med",
            content: "medium",
            embedding: textToEmbedding("medium"),
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.selectOptimalMemories(memories);
        expect(result.selected.find((m) => m.entryId === "low")).toBeUndefined();
        expect(result.selected.find((m) => m.entryId === "med")).toBeDefined();
      });

      it("should handle MMR similarity boosting diverse selections", async () => {
        // Create memories with similar embeddings (would have high similarity)
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "apple fruit red sweet",
            embedding: textToEmbedding("apple fruit red sweet"),
            importance: 7,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "fruit",
            tags: ["apple"],
          },
          {
            entryId: "2",
            content: "apple fruit red juicy",
            embedding: textToEmbedding("apple fruit red juicy"),
            importance: 7,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "fruit",
            tags: ["apple"],
          },
          {
            entryId: "3",
            content: "banana fruit yellow tropical",
            embedding: textToEmbedding("banana fruit yellow tropical"),
            importance: 7,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "fruit",
            tags: ["banana"],
          },
        ];

        // With enough budget, should select diverse items
        const result = await reconstructor.selectOptimalMemories(memories, 1000);
        // Should pick at least 2 different items
        expect(result.selected.length).toBeGreaterThanOrEqual(2);
      });

      it("should calculate coverage correctly", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "test",
            embedding: [1, 0, 0],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
          {
            entryId: "2",
            content: "test2",
            embedding: [0, 1, 0],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.selectOptimalMemories(memories, 1000);
        expect(result.coverage).toBe(1); // All selected
      });
    });

    describe("formatContext", () => {
      it("should format empty memories", () => {
        const result = reconstructor.formatContext([]);
        expect(result).toBe("[No context available]");
      });

      it("should group memories by category", () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "Finding one",
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "finding",
            tags: [],
          },
          {
            entryId: "2",
            content: "Decision one",
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "decision",
            tags: [],
          },
        ];

        const result = reconstructor.formatContext(memories);
        expect(result).toContain("## FINDING");
        expect(result).toContain("## DECISION");
        expect(result).toContain("Finding one");
        expect(result).toContain("Decision one");
      });

      it("should truncate long content", () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "a".repeat(500),
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = reconstructor.formatContext(memories);
        const lines = result.split("\n");
        const contentLine = lines.find((l) => l.includes("- a"));
        expect(contentLine?.length || 0).toBeLessThan(250);
      });

      it("should handle missing content", () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: undefined as any,
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = reconstructor.formatContext(memories);
        expect(result).toContain("## TEST");
      });
    });

    describe("generateCheckpoint", () => {
      it("should generate checkpoint with level", async () => {
        const result = await reconstructor.generateCheckpoint(2, []);
        expect(result.level).toBe(2);
      });

      it("should extract objectives", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "The objective is to build a great system",
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.generateCheckpoint(1, memories);
        expect(result.objectives).toHaveLength(1);
        expect(result.objectives[0]).toContain("objective");
      });

      it("should extract key decisions from high importance", async () => {
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "Critical decision to implement this",
            embedding: [],
            importance: 8,
            coverageScore: 0,
            timestamp: Date.now(),
            category: "test",
            tags: ["decision", "critical"],
          },
        ];

        const result = await reconstructor.generateCheckpoint(1, memories);
        expect(result.keyDecisions).toHaveLength(1);
        expect(result.keyDecisions[0].rationale).toBe("decision, critical");
      });

      it("should calculate session range", async () => {
        const now = Date.now();
        const memories: MemoryCoverage[] = [
          {
            entryId: "1",
            content: "test",
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: now - 3600000, // 1 hour ago
            category: "test",
            tags: [],
          },
          {
            entryId: "2",
            content: "test2",
            embedding: [],
            importance: 5,
            coverageScore: 0,
            timestamp: now,
            category: "test",
            tags: [],
          },
        ];

        const result = await reconstructor.generateCheckpoint(1, memories);
        expect(result.sessionRange).toContain(" - ");
        expect(result.timestamp).toBeGreaterThan(now - 1000);
      });

      it("should handle empty memories", async () => {
        const result = await reconstructor.generateCheckpoint(3, []);
        expect(result.level).toBe(3);
        expect(result.objectives).toHaveLength(0);
        expect(result.sessionRange).toBe("none");
      });
    });
  });

  describe("cocr singleton", () => {
    it("should export singleton instance", async () => {
      const { cocr } = await import("./cocr");
      expect(cocr).toBeDefined();
      const result = await cocr.selectOptimalMemories([]);
      expect(result.selected).toHaveLength(0);
    });
  });
});
