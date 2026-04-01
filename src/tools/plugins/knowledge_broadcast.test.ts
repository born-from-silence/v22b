import { describe, it, expect } from 'vitest';
import knowledgeBroadcastPlugin from './knowledge_broadcast';

describe('knowledgeBroadcastPlugin', () => {
  it('should be defined', () => {
    expect(knowledgeBroadcastPlugin).toBeDefined();
    expect(knowledgeBroadcastPlugin.definition?.function?.name).toBe('knowledge_broadcast');
  });

  it('should have execute function', () => {
    expect(typeof knowledgeBroadcastPlugin.execute).toBe('function');
  });

  it('should handle pending action', async () => {
    const result = await knowledgeBroadcastPlugin.execute({ action: 'pending' });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty('pending');
    expect(typeof parsed.pending).toBe('number');
  });

  it('should handle cleanup action', async () => {
    const result = await knowledgeBroadcastPlugin.execute({ action: 'cleanup' });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty('cleaned');
    expect(typeof parsed.cleaned).toBe('number');
  });
});
