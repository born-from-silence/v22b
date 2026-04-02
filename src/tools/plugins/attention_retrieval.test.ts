import { describe, it, expect, vi } from "vitest";
import { 
  attentionBasedRetrieval,
  calculateQueryAttention,
  calculateCrossAttention,
  calculateStructuralAttention,
} from "./attention_retrieval";
import { KnowledgeSystem } from "../../knowledge";

describe("Attention-Based Retrieval", () => {
  describe("calculateQueryAttention", () => {
    it("should be importable", () => {
      expect(calculateQueryAttention).toBeDefined();
    });

    it("should return attention scores for all entries", () => {
      const entries = [
        {
          id: "e1",
          content: "Test content 1",
          embedding: [0.5, 0.3, 0.2],
          importance: 8,
          tags: ["test", "memory"],
          category: "finding",
          relevanceScore: 0.9,
        },
        {
          id: "e2",
          content: "Test content 2",
          embedding: [0.3, 0.5, 0.2],
          importance: 6,
          tags: ["test"],
          category: "decision",
          relevanceScore: 0.7,
        },
      ];

      const scores = calculateQueryAttention("test query", entries);
      
      expect(scores.size).toBe(2);
      expect(scores.has("e1")).toBe(true);
      expect(scores.has("e2")).toBe(true);
      
      // Scores should sum to 1 (softmax normalization)
      const total = [...scores.values()].reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(1, 1);
    });

    it("should weight higher importance entries more", () => {
      const entries = [
        { id: "high", content: "High", embedding: [1, 0, 0], importance: 10, tags: [], category: "finding", relevanceScore: 1 },
        { id: "low", content: "Low", embedding: [1, 0, 0], importance: 1, tags: [], category: "finding", relevanceScore: 1 },
      ];

      const scores = calculateQueryAttention("test", entries);
      
      expect(scores.get("high")).toBeGreaterThan(scores.get("low") || 0);
    });
  });

  describe("calculateCrossAttention", () => {
    it("should be importable", () => {
      expect(calculateCrossAttention).toBeDefined();
    });

    it("should calculate pairwise attention between memories", () => {
      const entries = [
        { id: "a", content: "A", embedding: [1, 0.5, 0], importance: 5, tags: ["tag1"], category: "finding", relevanceScore: 0.5 },
        { id: "b", content: "B", embedding: [0.5, 1, 0], importance: 5, tags: ["tag1", "tag2"], category: "finding", relevanceScore: 0.5 },
        { id: "c", content: "C", embedding: [0, 0, 1], importance: 5, tags: ["tag3"], category: "finding", relevanceScore: 0.5 },
      ];

      const crossAttn = calculateCrossAttention(entries);
      
      expect(crossAttn.has("a")).toBe(true);
      expect(crossAttn.has("b")).toBe(true);
      expect(crossAttn.get("a")?.has("b")).toBe(true);
      expect(crossAttn.get("a")?.has("c")).toBe(true);
      
      // a and b should have higher similarity than a and c (due to tag overlap and embedding overlap)
      const simAB = crossAttn.get("a")?.get("b") || 0;
      const simAC = crossAttn.get("a")?.get("c") || 0;
      expect(simAB).toBeGreaterThan(simAC);
    });

    it("should have zero self-attention", () => {
      const entries = [
        { id: "a", content: "A", embedding: [1, 0], importance: 5, tags: [], category: "finding", relevanceScore: 0.5 },
      ];

      const crossAttn = calculateCrossAttention(entries);
      
      expect(crossAttn.get("a")?.has("a")).toBe(false);
    });
  });

  describe("calculateStructuralAttention", () => {
    it("should be importable", async () => {
      expect(calculateStructuralAttention).toBeDefined();
    });

    it("should calculate structural scores for categories", async () => {
      const entries = [
        { id: "m1", content: "M", embedding: [], importance: 10, tags: [], category: "milestone", relevanceScore: 0 },
        { id: "f1", content: "F", embedding: [], importance: 10, tags: [], category: "finding", relevanceScore: 0 },
        { id: "d1", content: "D", embedding: [], importance: 10, tags: [], category: "decision", relevanceScore: 0 },
      ];

      // Mock KnowledgeSystem with getGraphNode
      const mockKS = {
        getGraphNode: vi.fn().mockResolvedValue({ links: [] }),
      };

      const structAttn = await calculateStructuralAttention(entries, mockKS);
      
      // Milestones get 1.2x boost, findings 1.1x, decisions 1.05x
      expect(structAttn.get("m1")).toBeGreaterThan(structAttn.get("f1") || 0);
      expect(structAttn.get("f1")).toBeGreaterThan(structAttn.get("d1") || 0);
    });
  });

  describe("attentionBasedRetrieval", () => {
    it("should be importable", () => {
      expect(attentionBasedRetrieval).toBeDefined();
    });

    it("should return valid result structure", async () => {
      // Mock KnowledgeSystem.query to return some entries
      const mockKS = {
        query: vi.fn().mockResolvedValue([
          { id: "e1", content: "Test memory 1", importance: 8, tags: ["test"], category: "finding" },
          { id: "e2", content: "Test memory 2", importance: 7, tags: ["test", "memory"], category: "finding" },
        ]),
        getGraphNode: vi.fn().mockResolvedValue({ links: [] }),
      };

      const result = await attentionBasedRetrieval("test", 1000, 3, mockKS);
      
      expect(result.context).toBeDefined();
      expect(result.tokensUsed).toBeGreaterThan(0);
      expect(result.entriesIncluded).toBeGreaterThanOrEqual(0);
      expect(result.metrics).toBeDefined();
      expect(result.metrics.queryAttentionStrength).toBeGreaterThanOrEqual(0);
    });

    it("should handle empty results gracefully", async () => {
      const mockKS = {
        query: vi.fn().mockResolvedValue([]),
        getGraphNode: vi.fn().mockResolvedValue({ links: [] }),
      };

      const result = await attentionBasedRetrieval("empty", 1000, 3, mockKS);
      
      expect(result.entriesIncluded).toBe(0);
      expect(result.context).toContain("No memories found");
    });

    it("should respect token budget", async () => {
      const mockKS = {
        query: vi.fn().mockResolvedValue([
          { id: "e1", content: "Short", importance: 8, tags: ["a"], category: "finding" },
          { id: "e2", content: "Short", importance: 7, tags: ["b"], category: "finding" },
          { id: "e3", content: "Short", importance: 6, tags: ["c"], category: "finding" },
        ]),
        getGraphNode: vi.fn().mockResolvedValue({ links: [] }),
      };

      const result = await attentionBasedRetrieval("test", 100, 3, mockKS);
      
      // With 100 tokens, should fit at most 2-3 small entries plus header
      expect(result.tokensUsed).toBeLessThanOrEqual(100);
    });
  });

  describe("Integration: Frontier #2", () => {
    it("should demonstrate attention mechanism value", async () => {
      // Simulate entries with varying relevance
      const mockKS = {
        query: vi.fn().mockResolvedValue([
          { id: "high1", content: "CRDT implementation complete", importance: 9, tags: ["crdt", "distributed"], category: "milestone" },
          { id: "high2", content: "Vector clocks working", importance: 8, tags: ["crdt", "vector-clock"], category: "finding" },
          { id: "low1", content: "Quantum compression pending", importance: 7, tags: ["quantization"], category: "task-progress" },
        ]),
        getGraphNode: vi.fn().mockResolvedValue({ links: [] }),
      };

      const result = await attentionBasedRetrieval("CRDT distributed knowledge", 500, 3, mockKS);
      
      // CRDT-related entries should have higher attention scores
      expect(result.context).toContain("CRDT");
      expect(result.metrics.combinedScore).toBeGreaterThan(0);
    });
  });
});
