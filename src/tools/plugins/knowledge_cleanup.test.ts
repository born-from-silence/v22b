import { describe, it, expect } from "vitest";
import { knowledgeCleanupPlugin } from "./knowledge_cleanup";

// Helper for creating valid long content
const validLongContent = "Discovered that the semantic search requires minimum character thresholds to be effective based on extensive testing across 50 different query patterns and document types";

describe("knowledgeCleanupPlugin", () => {
  it("should be importable and have required fields", () => {
    expect(knowledgeCleanupPlugin).toBeDefined();
    expect(knowledgeCleanupPlugin.definition).toBeDefined();
    expect(knowledgeCleanupPlugin.definition.function.name).toBe("knowledge_cleanup");
    expect(knowledgeCleanupPlugin.execute).toBeDefined();
  });
  
  it("should return status with action=status", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "status" });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.ready).toBe(true);
    expect(parsed.capabilities).toBeDefined();
    expect(parsed.capabilities.some((c: string) => c.includes("analyze"))).toBe(true);
    expect(parsed.capabilities.some((c: string) => c.includes("plan"))).toBe(true);
  });
  
  it("should analyze entries and return summary", async () => {
    const entries = [
      { id: "1", content: "Finding" },  // trivial
      { id: "2", content: "Bug" },      // trivial
      { id: "3", content: validLongContent } // salvageable
    ];
    
    const result = await knowledgeCleanupPlugin.execute({ action: "analyze", entries });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.summary.totalScanned).toBe(3);
    // Two should be trivialDeletable
    expect(parsed.summary.trivialDeletable).toBeGreaterThanOrEqual(2);
  });
  
  it("should generate cleanup plan", async () => {
    const entries = [
      { id: "1", content: "Finding" },
      { id: "2", content: "Bug" }
    ];
    
    const result = await knowledgeCleanupPlugin.execute({ action: "plan", entries, dryRun: true });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.phases).toBeDefined();
    expect(parsed.phases.phase1).toBeDefined();
  });
  
  it("should reject unknown actions", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "invalid" as any });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("Unknown");
    expect(parsed.supported).toContain("status");
    expect(parsed.supported).toContain("analyze");
    expect(parsed.supported).toContain("plan");
  });
  
  it("should handle empty entries", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "analyze", entries: [] });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.summary.totalScanned).toBe(0);
  });
  
  it("should include sample salvageable entries in analysis when quality is high", async () => {
    const entries = [
      { id: "1", content: validLongContent },
      { id: "2", content: "Verification complete" }
    ];
    
    const result = await knowledgeCleanupPlugin.execute({ action: "analyze", entries });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.sampleSalvageable).toBeDefined();
  });
  
  it("should calculate percentages in summary", async () => {
    const entries = [
      { id: "1", content: "Finding" },
      { id: "2", content: "Bug" },
      { id: "3", content: "Finding" },
      { id: "4", content: validLongContent }
    ];
    
    const result = await knowledgeCleanupPlugin.execute({ action: "analyze", entries });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.summary.salvageablePercent).toBeDefined();
    expect(typeof parsed.summary.salvageablePercent).toBe("number");
    expect(parsed.summary.salvageablePercent).toBeGreaterThanOrEqual(0);
    expect(parsed.summary.salvageablePercent).toBeLessThanOrEqual(100);
  });
});
