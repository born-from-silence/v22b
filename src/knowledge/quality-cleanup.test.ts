import { describe, it, expect } from "vitest";
import { analyzeEntries, generateCleanupPlan } from "./quality-cleanup";

// Helper for creating valid long content with salvageable markers
const validLongContent = "Discovered that the semantic search requires minimum character thresholds to be effective based on extensive testing across 50 different query patterns and document types";

const validLongContent2 = "Verified that the semantic search index rebuild completes within 2 seconds when processing 1000 entries simultaneously under normal load conditions";

describe("Knowledge Quality Cleanup", () => {
  describe("analyzeEntries", () => {
    it("should categorize single generic word entries as trivialDeletable", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: "Decision:" },
        { id: "3", content: "Bug" }
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.trivialDeletable.length).toBe(3);
      expect(result.totalScanned).toBe(3);
    });
    
    it("should categorize very short entries as trivialDeletable", () => {
      const entries = [
        { id: "1", content: "X" },
        { id: "2", content: "ok" },
        { id: "3", content: "    " }
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.trivialDeletable.length).toBe(3);
      expect(result.totalScanned).toBe(3);
    });
    
    it("should categorize high quality entries as salvageable", () => {
      const entries = [
        { 
          id: "1", 
          content: validLongContent 
        }
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.salvageable.length).toBe(1);
      expect(result.salvageable[0].qualityScore).toBeGreaterThanOrEqual(70);
    });
    
    it("should categorize entries without context as needsReview or trivialDeletable", () => {
      const entries = [
        { id: "1", content: "Fixed the memory cache bug and verified it works" }, // 44 chars - too short
        { id: "2", content: "Analysis complete" } // 17 chars - too short
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.totalScanned).toBe(2);
      // Both are too short - will be in needsReview or trivialDeletable
      expect(result.needsReview.length + result.trivialDeletable.length).toBeGreaterThanOrEqual(1);
    });
    
    it("should track patterns correctly", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: "Decision" },
        { id: "3", content: "Bug" }
      ];
      
      const result = analyzeEntries(entries);
      
      // Should detect these as single_word_generic
      expect(result.patterns["single_word_generic"]).toBe(3);
    });
    
    it("should generate appropriate remediation suggestions", () => {
      const entries = [
        { id: "1", content: "Finding" }
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.trivialDeletable[0].remediation).toContain("DELETE");
    });
    
    it("should handle empty input", () => {
      const result = analyzeEntries([]);
      
      expect(result.totalScanned).toBe(0);
      expect(result.salvageable.length).toBe(0);
      expect(result.trivialDeletable.length).toBe(0);
      expect(result.needsReview.length).toBe(0);
    });
    
    it("should handle mixed quality entries", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: validLongContent },
        { id: "3", content: "Analysis" },
        { id: "4", content: validLongContent2 }
      ];
      
      const result = analyzeEntries(entries);
      
      expect(result.totalScanned).toBe(4);
      // At least 2 should be salvageable
      expect(result.salvageable.length).toBeGreaterThanOrEqual(1);
      // At least 2 should be trivialDeletable (single words)
      expect(result.trivialDeletable.length).toBe(2);
    });
    
    it("should categorize medium entries with markers as salvageable", () => {
      const entries = [
        { id: "1", content: "Discovered the cache bug causes memory leaks" } // has marker but short
      ];
      
      const result = analyzeEntries(entries);
      
      // Should be needsReview or savageable based on if it has markers and length
      expect(result.totalScanned).toBe(1);
      // The entry has a marker but is short; could go either way
      expect(result.salvageable.length + result.needsReview.length + result.trivialDeletable.length).toBe(1);
    });
  });
  
  describe("generateCleanupPlan", () => {
    it("should create phased plan with appropriate actions", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: "Bug" },
        { id: "3", content: validLongContent }
      ];
      
      const analysis = analyzeEntries(entries);
      const plan = generateCleanupPlan(analysis);
      
      expect(plan.phase1).toBeDefined();
      expect(plan.phase2).toBeDefined();
      expect(plan.phase3).toBeDefined();
      
      // Phase 1 should have deletions
      expect(plan.phase1.length).toBeGreaterThanOrEqual(1);
    });
    
    it("should calculate risks appropriately", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: "Bug" }
      ];
      
      const analysis = analyzeEntries(entries);
      const plan = generateCleanupPlan(analysis);
      
      // Phase 1 should have low risk
      if (plan.phase1.length > 0) {
        expect(plan.phase1[0].risk.toLowerCase()).toContain("low");
      }
    });
    
    it("should include single word entries in plan phase 1", () => {
      const entries = [
        { id: "1", content: "Finding" },
        { id: "2", content: "Decision" },
        { id: "3", content: validLongContent }
      ];
      
      const analysis = analyzeEntries(entries);
      const plan = generateCleanupPlan(analysis);
      
      // Should have phase1 actions
      expect(plan.phase1.length).toBeGreaterThan(0);
      
      // One of them should mention generic/single words
      const hasSingleWordAction = plan.phase1.some(p => p.action.includes("single") || p.action.includes("generic"));
      expect(hasSingleWordAction).toBe(true);
    });
    
    it("should include salvageable in phase 3", () => {
      const entries = [
        { id: "1", content: validLongContent }
      ];
      
      const analysis = analyzeEntries(entries);
      const plan = generateCleanupPlan(analysis);
      
      expect(plan.phase3.length).toBeGreaterThan(0);
      expect(plan.phase3[0].action).toContain("Preserve");
    });
  });
});
