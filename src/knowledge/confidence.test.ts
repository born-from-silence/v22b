import { describe, it, expect } from 'vitest';
import { calculateEffectiveConfidence, parseDuration } from './confidence';

describe('confidence', () => {
  describe('calculateEffectiveConfidence', () => {
    it('should calculate confidence for fresh item', () => {
      const now = Date.now();
      const result = calculateEffectiveConfidence({
        confidence: 10,
        timestamp: now,
        type: 'finding'
      }, now);
      expect(result).toBeCloseTo(10, 1);
    });

    it('should decay confidence over time', () => {
      const now = Date.now();
      const twoWeeksAgo = now - 14 * 24 * 60 * 60 * 1000;
      const result = calculateEffectiveConfidence({
        confidence: 10,
        timestamp: twoWeeksAgo,
        type: 'finding' // 14 day half-life
      }, now);
      expect(result).toBeCloseTo(5, 0.1); // Half after one half-life
    });
  });

  describe('parseDuration', () => {
    it('should parse days', () => {
      expect(parseDuration('7d')).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it('should parse weeks', () => {
      expect(parseDuration('2w')).toBe(14 * 24 * 60 * 60 * 1000);
    });

    it('should parse months', () => {
      expect(parseDuration('1m')).toBe(30 * 24 * 60 * 60 * 1000);
    });

    it('should throw on invalid format', () => {
      expect(() => parseDuration('invalid')).toThrow();
    });
  });
});
