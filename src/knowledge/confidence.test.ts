import { describe, it, expect, beforeEach, vi } from "vitest";
import { RelevanceScorer, DEFAULT_DECAY_CONFIG, type DecayConfig } from "./confidence";

describe("RelevanceScorer", () => {
  let scorer: RelevanceScorer;
  let mockNow: number;

  beforeEach(() => {
    scorer = new RelevanceScorer();
    mockNow = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(mockNow);
  });

  describe("calculateRelevance", () => {
    it("should return original relevance for fresh memories", () => {
      // Fresh memory (age=0) with 0 access count = exactly original
      const relevance = scorer.calculateRelevance(10, mockNow, 0);
      expect(relevance).toBe(10);
    });

    it("should apply boost for reinforced memories", () => {
      // Same age, but with 1 access = 10% boost
      const relevance = scorer.calculateRelevance(10, mockNow, 1);
      expect(relevance).toBe(11); // 10 * 1.1
    });

    it("should decay relevance over time", () => {
      // 24 hours = 50% decay with default config
      const timestamp = mockNow - 24 * 60 * 60 * 1000;
      const relevance = scorer.calculateRelevance(10, timestamp);
      expect(relevance).toBeLessThan(10);
      expect(relevance).toBeGreaterThan(4); // ~50% + some boost
    });

    it("should never go below minRelevance", () => {
      // Very old memory
      const timestamp = mockNow - 365 * 24 * 60 * 60 * 1000; // 1 year
      const relevance = scorer.calculateRelevance(10, timestamp);
      expect(relevance).toBeGreaterThanOrEqual(DEFAULT_DECAY_CONFIG.minRelevance);
    });

    it("should boost relevance based on access count", () => {
      const timestamp = mockNow - 12 * 60 * 60 * 1000; // 12 hours
      
      const noAccess = scorer.calculateRelevance(10, timestamp, 0);
      const someAccess = scorer.calculateRelevance(10, timestamp, 5);
      
      expect(someAccess).toBeGreaterThan(noAccess);
    });

    it("should cap relevance at original * 2.0", () => {
      // Very well reinforced memory
      const relevance = scorer.calculateRelevance(10, mockNow, 100);
      expect(relevance).toBeLessThanOrEqual(20); // 2x original
    });
  });

  describe("getDecayFactor", () => {
    it("should return 0.5 for 24 hours (default half-life)", () => {
      const factor = scorer.getDecayFactor(24);
      expect(factor).toBeCloseTo(0.5, 1);
    });

    it("should return ~1.0 for 0 hours", () => {
      const factor = scorer.getDecayFactor(0);
      expect(factor).toBeCloseTo(1.0, 1);
    });

    it("should return ~0.25 for 48 hours", () => {
      const factor = scorer.getDecayFactor(48);
      expect(factor).toBeCloseTo(0.25, 2);
    });
  });

  describe("estimateRemainingRelevancePercent", () => {
    it("should return 50% after 24 hours", () => {
      const percent = scorer.estimateRemainingRelevancePercent(24);
      expect(percent).toBeCloseTo(50, 0);
    });

    it("should return ~97% after 1 hour", () => {
      const percent = scorer.estimateRemainingRelevancePercent(1);
      expect(percent).toBeCloseTo(97, 0); // Allow more tolerance
    });
  });

  describe("custom configuration", () => {
    it("should accept custom half-life", () => {
      const customScorer = new RelevanceScorer({ halfLifeHours: 12 });
      const factor = customScorer.getDecayFactor(12);
      expect(factor).toBeCloseTo(0.5, 1);
    });

    it("should accept custom minimum relevance", () => {
      const customScorer = new RelevanceScorer({ minRelevance: 5 });
      const old = customScorer.calculateRelevance(10, mockNow - 365 * 24 * 60 * 60 * 1000);
      expect(old).toBeGreaterThanOrEqual(5);
    });
  });
});
