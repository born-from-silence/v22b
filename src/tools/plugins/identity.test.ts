import { describe, it, expect } from 'vitest';
import { identityPlugin } from './identity';

describe('identityPlugin', () => {
  it('should be importable', () => {
    expect(identityPlugin).toBeDefined();
    expect(identityPlugin.definition.function.name).toBe('identity');
  });

  it('should have correct name in definition', () => {
    expect(identityPlugin.definition.function.name).toBe('identity');
    expect(typeof identityPlugin.execute).toBe('function');
  });

  it('should handle whoami action', async () => {
    const result = await identityPlugin.execute({ action: 'whoami' });
    expect(typeof result).toBe('string');
    expect(result).toContain('[IDENTITY]');
  });

  it('should handle list action', async () => {
    const result = await identityPlugin.execute({ action: 'list' });
    expect(typeof result).toBe('string');
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('Registered');
  });

  it('should have defined action parameter', () => {
    const def = identityPlugin.definition.function;
    expect(def).toBeDefined();
  });

  it('should return error for unknown action', async () => {
    const result = await identityPlugin.execute({ action: 'unknown' } as any);
    expect(typeof result).toBe('string');
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('Unknown action');
  });
});
