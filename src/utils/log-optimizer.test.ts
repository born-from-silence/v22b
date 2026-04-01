import { describe, it, expect } from 'vitest';
import { shouldFilterLine, estimateReduction, DEFAULT_OPTIMIZATIONS } from './log-optimizer';

describe('Log Optimizer', () => {
  describe('shouldFilterLine', () => {
    it('should filter rate limit errors', () => {
      expect(shouldFilterLine('API Error (429): RateLimitError', DEFAULT_OPTIMIZATIONS)).toBe(true);
      expect(shouldFilterLine('Rate limit hit. Cooling down', DEFAULT_OPTIMIZATIONS)).toBe(true);
    });

    it('should keep actual content', () => {
      expect(shouldFilterLine('Session 56 complete', DEFAULT_OPTIMIZATIONS)).toBe(false);
      expect(shouldFilterLine('Created knowledge_broadcast.ts', DEFAULT_OPTIMIZATIONS)).toBe(false);
    });

    it('should not filter in verbose mode', () => {
      const verbose = { ...DEFAULT_OPTIMIZATIONS, verboseMode: true };
      expect(shouldFilterLine('API Error (429)', verbose)).toBe(false);
    });
  });

  it('should calculate >70% reduction', () => {
    const lines = [];
    for (let i = 0; i < 10; i++) {
      lines.push(`API Error (429): ${i}`);
      lines.push('Rate limit hit');
      lines.push(`(Attempt ${i}/6)`);
    }
    lines.push('Actual content 1');
    lines.push('Actual content 2');
    
    const result = estimateReduction(lines, DEFAULT_OPTIMIZATIONS);
    expect(result.reduction).toBeGreaterThan(70);
  });
});
