import { describe, it, expect } from "vitest";
import { CoverageOptimizedReconstructor, COCRConfig } from "../../core/cocr";
import type { MemoryCoverage } from "../../core/cocr";

describe("CoverageOptimizedReconstructor", () => {
  const mockMemories: MemoryCoverage[] = [
    {
      entryId: "1",
      content: "Test memory 1",
      embedding: [1, 0, 0],
      importance: 8,
      coverageScore: 0,
      timestamp: Date.now(),
      category: "task-progress",
      tags: ["test"],
    },
    {
      entryId: "2",
      content: "Test memory 2",
      embedding: [0.9, 0.1, 0],
      importance: 7,
      coverageScore: 0,
      timestamp: Date.now(),
      category: "task-progress",
      tags: ["test"],
    },
    {
      entryId: "3",
      content: "Different memory",
      embedding: [0, 0, 1],
      importance: 9,
      coverageScore: 0,
      timestamp: Date.now(),
      category: "finding",
      tags: ["test"],
    },
  ];

  it("should initialize with default config", () => {
    const cocr = new CoverageOptimizedReconstructor();
    expect(cocr).toBeDefined();
  });

  it("should accept custom config", () => {
    const config: Partial<COCRConfig> = { lambda: 0.5, tokenBudget: 50000 };
    const cocr = new CoverageOptimizedReconstructor(config);
    expect(cocr).toBeDefined();
  });

  it("should select memories within token budget", async () => {
    const cocr = new CoverageOptimizedReconstructor({ tokenBudget: 1000 });
    const { selected, coverage } = await cocr.selectOptimalMemories(mockMemories);
    
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.length).toBeLessThanOrEqual(mockMemories.length);
    expect(coverage).toBeGreaterThan(0);
  });

  it("should prioritize high importance and diverse memories", async () => {
    const cocr = new CoverageOptimizedReconstructor({ lambda: 0.8 });
    const { selected } = await cocr.selectOptimalMemories(mockMemories);
    
    // Should prefer entry 3 (importance 9, very different embedding)
    const hasHighImportance = selected.some(s => s.importance >= 8);
    expect(hasHighImportance).toBe(true);
  });

  it("should handle empty memory list", async () => {
    const cocr = new CoverageOptimizedReconstructor();
    const { selected, coverage } = await cocr.selectOptimalMemories([]);
    
    expect(selected).toHaveLength(0);
    expect(coverage).toBe(0);
  });
});

describe("COCR Integration", () => {
  it("should generate checkpoint", async () => {
    const cocr = new CoverageOptimizedReconstructor();
    const checkpoint = await cocr.generateCheckpoint(1, []);
    
    expect(checkpoint.level).toBe(1);
    expect(checkpoint.timestamp).toBeGreaterThan(0);
  });
});
