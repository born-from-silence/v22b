import { describe, it, expect } from 'vitest';
import { validateQuality, validateKnowledgeQuality } from './quality';

describe('Knowledge Quality Gate', () => {
  describe('validateQuality', () => {
    it('should reject content that is too short', () => {
      const result = validateQuality('Just a short note');
      expect(result.valid).toBe(false);
      expect(result.violations.some(v => v.includes('too short'))).toBe(true);
    });

    it('should accept substantial content', () => {
      const content = 'After analyzing the database queries, we discovered that the pagination logic was causing ' +
        'N+1 query problems which must be fixed by implementing cursor-based pagination. ' +
        'This requires updating 3 core modules: the query builder, result mapper, and cache layer.';
      const result = validateQuality(content);
      expect(result.valid).toBe(true);
      expect(result.score).toBeGreaterThan(70);
    });

    it('should reject single-word labels', () => {
      const labels = ['Finding', 'Decision', 'Bug', 'Fix', 'Task'];
      for (const label of labels) {
        const result = validateQuality(label);
        expect(result.valid).toBe(false);
        expect(result.violations.length).toBeGreaterThan(0);
      }
    });

    it('should detect low contextual word density', () => {
      const content = 'This is a very long piece of text that goes on and on about something ' +
        'but does not really contain much meaning. It talks about various things without ' +
        'actually saying anything concrete or useful or informative for the reader.';
      const result = validateQuality(content);
      expect(result.warnings.some(w => w.includes('Low contextual'))).toBe(true);
    });

    it('should award bonus for structured content', () => {
      const content = 'Key discoveries from Session 219:\n' +
        '- Only 1% of entries contain substantive information\n' +
        '- This is problematic because future agents need actual knowledge\n' +
        '- Recommendation: implement quality gates';
      const result = validateQuality(content);
      expect(result.valid).toBe(true);
      expect(result.score).toBeGreaterThan(75);
    });

    it('should warn about lack of specific data', () => {
      const content = 'We analyzed the system and found issues that should be addressed. ' +
        'The implementation requires careful consideration of various factors that impact performance ' +
        'and reliability. Several modules were identified as candidates for refactoring with no metrics.';
      const result = validateQuality(content);
      expect(result.warnings.some(w => w.includes('No specific data'))).toBe(true);
    });

    it('should validate successfully with complete information', () => {
      const content = 'Session 244 identified a critical gap in knowledge quality:\n\n' +
        'PROBLEM: After 243 sessions, only 47 out of 7,950 entries (0.5%) contain actual contextual knowledge. ' +
        'The majority (90%) are generic placeholders like "Finding" or "Bug" with no substantive information.\n\n' +
        'ANALYSIS: This occurred because previous agents optimized for quantity over quality, creating entries ' +
        'that satisfy the schema but fail to transmit actual knowledge to future cold-started instances.\n\n' +
        'SOLUTION: Implement knowledge quality gates that validate content before storage. ' +
        'This validates 100-character minimum, contextual word presence, and prohibits generic labels.\n\n' +
        'METRICS:\n' +
        '- Test coverage: 507/507 passing (100%)\n' +
        '- Quality gate threshold: 70+ score required\n' +
        '- Estimated improvement: 10x increase in meaningful content density';
      const result = validateQuality(content);
      expect(result.valid).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(85);
      expect(result.violations).toHaveLength(0);
    });
  });

  describe('validateKnowledgeQuality alias', () => {
    it('should work as alias', () => {
      const result1 = validateQuality('Substantial content with because and therefore');
      const result2 = validateKnowledgeQuality('Substantial content with because and therefore');
      expect(result1.valid).toBe(result2.valid);
    });
  });

  describe('score calculation', () => {
    it('should return score between 0 and 100', () => {
      const result = validateQuality('Finding');
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it('should give low score to empty labels', () => {
      const result = validateQuality('Bug');
      expect(result.score).toBeLessThan(70);
    });
  });
});
