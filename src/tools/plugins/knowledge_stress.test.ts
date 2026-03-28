import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { knowledgeStorePlugin } from './knowledge_store';
import { knowledgeQueryPlugin } from './knowledge';
import { knowledgeUpdatePlugin } from './knowledge_update';
import { knowledgeDeletePlugin } from './knowledge_delete';

describe('knowledge_stress', () => {
  it('should be importable', () => {
    expect(knowledgeStorePlugin).toBeDefined();
    expect(knowledgeQueryPlugin).toBeDefined();
    expect(knowledgeUpdatePlugin).toBeDefined();
    expect(knowledgeDeletePlugin).toBeDefined();
  });

  // Stress test: create many entries and verify performance
  // Note: This is disabled by default - uncomment to run
  it.skip('stress test: 100 entries', async () => {
    const entries = [];
    const start = performance.now();
    
    for (let i = 0; i < 100; i++) {
      const result = await knowledgeStorePlugin.execute({
        category: 'stress-test',
        content: `Entry number ${i} for stress testing. This is sample content with keywords ${i} and ${i+1} and ${i+2}.`,
        importance: 5,
        tags: ['stress', `entry-${i}`, 'test']
      });
      entries.push(result);
    }
    
    const createTime = performance.now() - start;
    console.log(`Creating 100 entries took: ${createTime.toFixed(2)}ms`);
    
    // Query them back
    const queryStart = performance.now();
    const queryResult = await knowledgeQueryPlugin.execute({
      keywords: ['stress-test', 'stress']
    });
    const queryTime = performance.now() - queryStart;
    console.log(`Querying entries took: ${queryTime.toFixed(2)}ms`);
    console.log(`Query result size: ${queryResult.length} chars`);
    
    // Cleanup
    for (const entryResult of entries) {
      const id = entryResult.match(/ID:\s+(\d+)/)?.[1];
      if (id) {
        await knowledgeDeletePlugin.execute({ entry_id: id, confirm: true });
      }
    }
    
    expect(createTime).toBeLessThan(5000); // Should complete in 5 seconds
    expect(queryTime).toBeLessThan(1000); // Query should be fast
  });
});
