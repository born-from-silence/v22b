import { describe, it, expect } from 'vitest';
import knowledgeBroadcastPlugin from './knowledge_broadcast';

describe('knowledgeBroadcastPlugin', () => {
  it('should be defined with correct structure', () => {
    expect(knowledgeBroadcastPlugin).toBeDefined();
    expect(knowledgeBroadcastPlugin.definition?.function?.name).toBe('knowledge_broadcast');
    expect(typeof knowledgeBroadcastPlugin.execute).toBe('function');
  });

  it('should have required parameters in definition', () => {
    const params = knowledgeBroadcastPlugin.definition.function.parameters as {
      type: string;
      properties: { action: { enum: string[] } };
    };
    expect(params.type).toBe('object');
    expect(params.properties).toHaveProperty('action');
    expect(params.properties.action.enum).toContain('broadcast');
    expect(params.properties.action.enum).toContain('pending');
    expect(params.properties.action.enum).toContain('sync');
    expect(params.properties.action.enum).toContain('cleanup');
  });

  describe('broadcast action', () => {
    it('should handle broadcast with high importance threshold', async () => {
      const result = await knowledgeBroadcastPlugin.execute({
        action: 'broadcast',
        min_importance: 10
      });
      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
    });

    it('should broadcast critical findings', async () => {
      const result = await knowledgeBroadcastPlugin.execute({
        action: 'broadcast',
        min_importance: 9,
        dryRun: true
      });
      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
    });
  });
});
