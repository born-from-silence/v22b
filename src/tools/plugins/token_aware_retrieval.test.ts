/**
 * Tests for Token-Aware Retrieval Plugin
 */

import { describe, it, expect } from 'vitest';
import { tokenAwareRetrievalPlugin } from './token_aware_retrieval.js';

describe('TokenAwareRetrieval', () => {
  it('should be importable', () => {
    expect(tokenAwareRetrievalPlugin).toBeDefined();
    expect(tokenAwareRetrievalPlugin.definition.function.name).toBe('token_aware_retrieval');
  });

  it('should execute and return context', async () => {
    const result = await tokenAwareRetrievalPlugin.execute({
      query: 'test',
      max_tokens: 500
    });

    const parsed = JSON.parse(result);
    expect(parsed.context).toBeDefined();
    expect(parsed.tokens_used).toBeGreaterThan(0);
    expect(parsed.entries_included).toBeDefined();
    expect(parsed.entry_ids).toBeInstanceOf(Array);
  });
});
