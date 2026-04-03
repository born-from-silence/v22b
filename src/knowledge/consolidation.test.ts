/**
 * Consolidation System Tests
 * 
 * Enhancement Frontier #11 - Memory Consolidation System
 */

import { describe, it, expect } from "vitest";
import {
  findConsolidationCandidates,
  calculateSemanticSimilarity,
  suggestConsolidationStrategy,
  generateConsolidatedContent,
  estimateMemoryReduction,
  type ConsolidationCandidate
} from "./consolidation";

describe("Consolidation System", () => {
  describe("calculateSemanticSimilarity", () => {
    it("should return 1.0 for identical content", () => {
      const entry1: ConsolidationCandidate = {
        entryId: "test1",
        content: "This is exactly the same content",
        category: "finding",
        importance: 5,
        tags: ["test", "duplicate"]
      };
      const entry2 = { ...entry1, entryId: "test2" };
      
      const similarity = calculateSemanticSimilarity(entry1, entry2);
      expect(similarity).toBeGreaterThan(0.95);
    });
    
    it("should return lower similarity for different content", () => {
      const entry1: ConsolidationCandidate = {
        entryId: "test1",
        content: "The system is working correctly",
        category: "finding",
        importance: 5,
        tags: ["system"]
      };
      const entry2: ConsolidationCandidate = {
        entryId: "test2",
        content: "Something completely different here",
        category: "finding",
        importance: 5,
        tags: ["different"]
      };
      
      const similarity = calculateSemanticSimilarity(entry1, entry2);
      expect(similarity).toBeLessThan(0.5);
    });
  });
  
  describe("findConsolidationCandidates", () => {
    it("should find duplicate cluster for identical entries", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "dup1",
          content: "Critical bug found in authentication system that allows bypass",
          category: "bug",
          importance: 9,
          tags: ["critical", "security", "auth"]
        },
        {
          entryId: "dup2",
          content: "Critical bug found in authentication system that allows bypass",
          category: "bug",
          importance: 9,
          tags: ["critical", "security", "auth"]
        },
        {
          entryId: "unique1",
          content: "Something completely different about the database",
          category: "finding",
          importance: 5,
          tags: ["database"]
        }
      ];
      
      const candidates = findConsolidationCandidates(entries, 0.85);
      expect(candidates).toHaveLength(1);
      expect(candidates[0].entryIds).toContain("dup1");
      expect(candidates[0].entryIds).toContain("dup2");
      expect(candidates[0].averageSimilarity).toBeGreaterThan(0.85);
    });
    
    it("should return empty array if no duplicates", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "a1",
          content: "First unique observation about the system",
          category: "finding",
          importance: 5,
          tags: ["first"]
        },
        {
          entryId: "a2",
          content: "Second unique finding that is very different",
          category: "decision",
          importance: 7,
          tags: ["second"]
        }
      ];
      
      const candidates = findConsolidationCandidates(entries, 0.85);
      expect(candidates).toHaveLength(0);
    });
    
    it("should use threshold parameter", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "s1",
          content: "The system worked well today",
          category: "milestone",
          importance: 5,
          tags: ["test"]
        },
        {
          entryId: "s2",
          content: "The system worked well today also",
          category: "milestone",
          importance: 5,
          tags: ["test"]
        }
      ];
      
      const highThreshold = findConsolidationCandidates(entries, 0.95);
      const lowThreshold = findConsolidationCandidates(entries, 0.70);
      
      // High threshold may find nothing, low threshold should find the cluster
      expect(lowThreshold.length).toBeGreaterThanOrEqual(highThreshold.length);
    });
  });
  
  describe("suggestConsolidationStrategy", () => {
    it("should suggest bug-specific strategy for bug category", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "b1",
          content: "Test",
          category: "bug",
          importance: 5,
          tags: []
        }
      ];
      
      const strategy = suggestConsolidationStrategy(entries);
      expect(strategy).toContain("bug report");
    });
    
    it("should suggest cross-category strategy for mixed types", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "f1",
          content: "Test",
          category: "finding",
          importance: 5,
          tags: []
        },
        {
          entryId: "d1",
          content: "Test",
          category: "decision",
          importance: 5,
          tags: []
        }
      ];
      
      const strategy = suggestConsolidationStrategy(entries);
      expect(strategy).toContain("Cross-category");
    });
  });
  
  describe("generateConsolidatedContent", () => {
    it("should merge unique content from duplicate entries", () => {
      const entries: ConsolidationCandidate[] = [
        {
          entryId: "c1",
          content: "First observation about the bug",
          category: "bug",
          importance: 5,
          tags: ["bug", "first"]
        },
        {
          entryId: "c2",
          content: "Second observation about the bug",
          category: "bug",
          importance: 7,
          tags: ["bug", "second"]
        }
      ];
      
      const result = generateConsolidatedContent(entries);
      
      expect(result.mergedContent).toContain("Source 1");
      expect(result.mergedContent).toContain("Source 2");
      expect(result.mergedContent).toContain("First observation");
      expect(result.mergedContent).toContain("Second observation");
      expect(result.importance).toBe(7); // Max importance
      expect(result.tags).toContain("bug");
      expect(result.tags).toContain("first");
      expect(result.tags).toContain("second");
    });
    
    it("should handle empty array", () => {
      const result = generateConsolidatedContent([]);
      expect(result.title).toBe("");
      expect(result.mergedContent).toBe("");
    });
  });
  
  describe("estimateMemoryReduction", () => {
    it("should calculate reduction correctly", () => {
      const clusters = [
        { clusterId: "c1", entryIds: ["a", "b", "c"], averageSimilarity: 0.9, reason: "", consolidationStrategy: "" },
        { clusterId: "c2", entryIds: ["d", "e"], averageSimilarity: 0.95, reason: "", consolidationStrategy: "" }
      ];
      
      const result = estimateMemoryReduction(clusters);
      
      // 5 entries in 2 clusters -> 5 - 2 = 3 entries reduced
      expect(result.reductionEntries).toBe(3);
      expect(result.reductionPercent).toBe(60); // (3/5)*100
    });
    
    it("should return 0 for empty clusters", () => {
      const result = estimateMemoryReduction([]);
      expect(result.reductionEntries).toBe(0);
      expect(result.reductionPercent).toBe(0);
    });
  });
});
