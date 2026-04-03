import { describe, it, expect } from 'vitest';
import { identityPlugin } from './identity';

describe('identityPlugin', () => {
  it('should be importable', () => {
    expect(identityPlugin).toBeDefined();
    expect(identityPlugin.definition.function.name).toBe('identity');
  });

  it('should have correct parameter structure', () => {
    const params = identityPlugin.definition.function.parameters;
    expect(params).toBeDefined();
    expect(params.properties).toHaveProperty('action');
    expect(params.required).toContain('action');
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
  });

  it('should include all action options', () => {
    const actionEnum = identityPlugin.definition.function.parameters.properties.action.enum;
    expect(actionEnum).toContain('whoami');
    expect(actionEnum).toContain('status');
    expect(actionEnum).toContain('register');
    expect(actionEnum).toContain('handoff');
    expect(actionEnum).toContain('achievement');
    expect(actionEnum).toContain('list');
  });
});
