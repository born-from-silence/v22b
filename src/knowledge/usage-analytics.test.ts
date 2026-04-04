import { describe, it, expect, beforeEach } from "vitest";
import { UsageAnalytics } from "./usage-analytics";

describe("UsageAnalytics", () => {
  // Use fresh instance for each test to avoid state pollution
  let analytics: UsageAnalytics;

  beforeEach(() => {
    // Create without loading from disk to ensure clean state
    analytics = new UsageAnalytics();
    // Mark as initialized without loading existing events
    (analytics as any).initialized = true;
    (analytics as any).events = [];
  });

  describe("trackAccess", () => {
    it("should track access events", async () => {
      await analytics.trackAccess("entry-1", "test query", 1);
      const stats = analytics.getEntryStats("entry-1");
      
      expect(stats).not.toBeNull();
      expect(stats!.totalAccesses).toBe(1);
      expect(stats!.uniqueQueries.size).toBe(1);
    });

    it("should accumulate multiple accesses", async () => {
      await analytics.trackAccess("entry-1", "query 1", 1);
      await analytics.trackAccess("entry-1", "query 2", 1);
      await analytics.trackAccess("entry-1", "query 1", 2);
      
      const stats = analytics.getEntryStats("entry-1");
      expect(stats!.totalAccesses).toBe(3);
      expect(stats!.uniqueQueries.size).toBe(2);
    });

    it("should track different entries separately", async () => {
      await analytics.trackAccess("entry-1", "query", 1);
      await analytics.trackAccess("entry-2", "query", 1);
      
      const stats1 = analytics.getEntryStats("entry-1");
      const stats2 = analytics.getEntryStats("entry-2");
      
      expect(stats1!.totalAccesses).toBe(1);
      expect(stats2!.totalAccesses).toBe(1);
    });
  });

  describe("getHotEntries", () => {
    it("should identify hot entries by access count", async () => {
      // Hot entry - 10 accesses
      for (let i = 0; i < 10; i++) {
        await analytics.trackAccess("hot-entry", `query ${i}`, 1);
      }
      
      // Cold entry - 1 access
      await analytics.trackAccess("cold-entry", "query", 2);
      
      const hot = analytics.getHotEntries(5);
      
      expect(hot).toHaveLength(1);
      expect(hot[0].entryId).toBe("hot-entry");
      expect(hot[0].accessCount).toBe(10);
      expect(hot[0].uniqueSessions).toBe(1);
    });

    it("should require threshold to be met", async () => {
      // Only 1 access, below threshold of 5
      await analytics.trackAccess("entry", "query", 1);
      
      const hot = analytics.getHotEntries(5);
      expect(hot).toHaveLength(0);
    });

    it("should track entries above threshold in different sessions", async () => {
      // Entry with 5 accesses across 3 sessions
      await analytics.trackAccess("entry", "query", 1);
      await analytics.trackAccess("entry", "query", 1);
      await analytics.trackAccess("entry", "query", 2);
      await analytics.trackAccess("entry", "query", 2);
      await analytics.trackAccess("entry", "query", 3);
      
      const hot = analytics.getHotEntries(5);
      expect(hot).toHaveLength(1);
      expect(hot[0].uniqueSessions).toBe(3);
    });
  });

  describe("analyzeQueryPatterns", () => {
    it("should analyze query term frequency", async () => {
      await analytics.trackAccess("entry-1", "find memory system", 1);
      await analytics.trackAccess("entry-2", "find knowledge", 2);
      await analytics.trackAccess("entry-3", "memory recall", 3);
      
      const patterns = analytics.analyzeQueryPatterns();
      const findTerm = patterns.find(p => p.term === "find");
      const memoryTerm = patterns.find(p => p.term === "memory");
      
      expect(findTerm).toBeDefined();
      expect(findTerm!.frequency).toBe(2);
      
      expect(memoryTerm).toBeDefined();
      expect(memoryTerm!.frequency).toBe(2);
    });

    it("should filter out short terms", async () => {
      // Terms < 3 chars should be ignored
      await analytics.trackAccess("entry", "a b c find item", 1);
      
      const patterns = analytics.analyzeQueryPatterns();
      const shortTerms = patterns.filter(p => p.term.length < 3);
      
      expect(shortTerms.length).toBe(0);
    });
  });

  describe("generateHeatMap", () => {
    it("should categorize entries by activity", async () => {
      // Hot (10+ access)
      for (let i = 0; i < 12; i++) {
        await analytics.trackAccess("very-hot", `q${i}`, 1);
      }
      
      // Warm (3-9)
      for (let i = 0; i < 5; i++) {
        await analytics.trackAccess("warm", `q${i}`, 1);
      }
      
      // Cold (0-2)
      await analytics.trackAccess("cold", "query", 2);
      
      const heatMap = analytics.generateHeatMap();
      
      expect(heatMap.hotEntries).toContain("very-hot");
      expect(heatMap.warmEntries).toContain("warm");
      expect(heatMap.coldEntries).toContain("cold");
      expect(heatMap.totalTracked).toBe(3);
    });
  });

  describe("getEntryStats", () => {
    it("should return null for untracked entries", () => {
      const stats = analytics.getEntryStats("never-seen");
      expect(stats).toBeNull();
    });

    it("should calculate result rank and link follow rate", async () => {
      await analytics.trackAccess("entry", "query", 1, { 
        resultRank: 0, 
        followedLinks: true 
      });
      await analytics.trackAccess("entry", "query", 1, { 
        resultRank: 2, 
        followedLinks: false 
      });
      
      const stats = analytics.getEntryStats("entry");
      expect(stats!.avgResultRank).toBe(1); // (0 + 2) / 2
      expect(stats!.linkFollowRate).toBe(0.5); // 1 true / 2 total
    });
  });
});

