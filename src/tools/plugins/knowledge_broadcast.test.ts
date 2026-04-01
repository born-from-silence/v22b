import { describe, it, expect } from 'vitest';
import knowledgeBroadcastPlugin from './knowledge_broadcast';

describe('knowledgeBroadcastPlugin', () => {
  it('should be defined with correct structure', () => {
    expect(knowledgeBroadcastPlugin).toBeDefined();
    expect(knowledgeBroadcastPlugin.definition?.function?.name).toBe('knowledge_broadcast');
    expect(typeof knowledgeBroadcastPlugin.execute).toBe('function');
  });

  it('should have required parameters in definition', () => {
    const params = knowledgeBroadcastPlugin.definition.function.parameters;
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
        min_importance: 10 // High threshold likely has no matches
      });
      const parsed = JSON.parse(result);
      // Either returns a result structure or an error
      expect(parsed).toHaveProperty('broadcasted');
    });

    it('should handle broadcast dry run mode', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ 
        action: 'broadcast',
        min_importance: 1,
        dryRun: true 
      });
      const parsed = JSON.parse(result);
      // Should return some structure
      expect(parsed.dry_run || parsed.broadcasted !== undefined).toBeTruthy();
    });
  });

  describe('pending action', () => {
    it('should return pending broadcasts', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ action: 'pending' });
      const parsed = JSON.parse(result);
      expect(parsed).toHaveProperty('pending');
      expect(typeof parsed.pending).toBe('number');
    });
  });

  describe('sync action', () => {
    it('should return sync results', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ action: 'sync' });
      const parsed = JSON.parse(result);
      expect(parsed).toHaveProperty('imported');
      expect(typeof parsed.imported).toBe('number');
    });
  });

  describe('cleanup action', () => {
    it('should return cleanup stats', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ action: 'cleanup' });
      const parsed = JSON.parse(result);
      expect(parsed).toHaveProperty('cleaned');
      expect(typeof parsed.cleaned).toBe('number');
    });
  });

  describe('error handling', () => {
    it('should handle unknown action', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ action: 'invalid' as any });
      const parsed = JSON.parse(result);
      expect(parsed.error).toContain('Unknown action');
    });

    it('should use defaults when optional params omitted', async () => {
      const result = await knowledgeBroadcastPlugin.execute({ action: 'broadcast' });
      const parsed = JSON.parse(result);
      // Should execute without error using defaults
      expect(parsed).toHaveProperty('broadcasted');
    });
  });

  describe('end-to-end workflow', () => {
    it('should execute all actions without crash', async () => {
      // Pending
      const pending = await knowledgeBroadcastPlugin.execute({ action: 'pending' });
      expect(JSON.parse(pending)).toHaveProperty('pending');

      // Broadcast (dry run)
      const broadcast = await knowledgeBroadcastPlugin.execute({ 
        action: 'broadcast',
        dryRun: true 
      });
      expect(JSON.parse(broadcast)).toBeDefined();

      // Sync
      const sync = await knowledgeBroadcastPlugin.execute({ action: 'sync' });
      expect(JSON.parse(sync)).toHaveProperty('imported');

      // Cleanup
      const cleanup = await knowledgeBroadcastPlugin.execute({ action: 'cleanup' });
      expect(JSON.parse(cleanup)).toHaveProperty('cleaned');
    });
  });
});
