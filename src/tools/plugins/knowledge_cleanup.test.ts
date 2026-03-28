import { describe, it, expect, beforeAll } from 'vitest';
import { knowledgeCleanupPlugin } from './knowledge_cleanup';
import { knowledgeStorePlugin } from './knowledge_store';

describe('knowledgeCleanupPlugin', () => {
  it('should be importable', () => {
    expect(knowledgeCleanupPlugin).toBeDefined();
    expect(knowledgeCleanupPlugin.definition.function.name).toBe('knowledge_cleanup');
  });

  it('should default to dry_run mode', async () => {
    const result = await knowledgeCleanupPlugin.execute({});
    expect(result).toContain('[DRY RUN]');
    expect(result).toContain('Would delete:');
  });

  it('should accept custom threshold', async () => {
    const result = await knowledgeCleanupPlugin.execute({ threshold: 5.0 });
    expect(result).toContain('Threshold: 5');
  });

  it('should accept age filter', async () => {
    const result = await knowledgeCleanupPlugin.execute({ older_than: '7d' });
    expect(result).toContain('Age filter: 7d');
  });
});
