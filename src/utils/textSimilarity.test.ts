/**
 * Text Similarity Utilities Tests
 */

import { describe, it, expect } from "vitest";
import { textSimilarity, levenshteinSimilarity, jaccardSimilarity } from "./textSimilarity";

describe("Text Similarity", () => {
  describe("textSimilarity", () => {
    it("should return 1.0 for identical strings", () => {
      const text = "This is the same text";
      expect(textSimilarity(text, text)).toBe(1.0);
    });
    
    it("should return high similarity for nearly identical strings", () => {
      const text1 = "The system is working correctly today";
      const text2 = "The system is working correctly today";
      expect(textSimilarity(text1, text2)).toBeGreaterThan(0.8);
    });
    
    it("should return low similarity for different strings", () => {
      const text1 = "Completely different topic about databases";
      const text2 = "Something unrelated about user interfaces";
      expect(textSimilarity(text1, text2)).toBeLessThan(0.5);
    });
    
    it("should handle empty strings", () => {
      expect(textSimilarity("", "")).toBe(1.0);
      expect(textSimilarity("text", "")).toBe(0.0);
    });
    
    it("should be case insensitive", () => {
      const text1 = "The SYSTEM works Well";
      const text2 = "the system WORKS well";
      expect(textSimilarity(text1, text2)).toBeGreaterThan(0.9);
    });
  });
  
  describe("levenshteinSimilarity", () => {
    it("should return 1.0 for identical strings", () => {
      expect(levenshteinSimilarity("hello", "hello")).toBe(1.0);
    });
    
    it("should return lower similarity for similar strings", () => {
      const sim = levenshteinSimilarity("kitten", "sitting");
      expect(sim).toBeGreaterThan(0.5);
      expect(sim).toBeLessThan(1.0);
    });
  });
  
  describe("jaccardSimilarity", () => {
    it("should return 1.0 for identical word sets", () => {
      expect(jaccardSimilarity("a b c", "c b a")).toBe(1.0);
    });
    
    it("should calculate overlap correctly", () => {
      // 2 overlapping words out of 4 unique
      const sim = jaccardSimilarity("a b c", "b c d");
      expect(sim).toBeCloseTo(0.5, 1);
    });
  });
});
