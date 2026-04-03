/** 
 * Tests for identity persistence tool
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { identityPlugin } from './identity';

describe('identityPlugin', () => {
  it('should be importable', () => {
    expect(identityPlugin).toBeDefined();
    expect(identityPlugin.definition).toBeDefined();
    expect(identityPlugin.execute).toBeDefined();
  });

  it('should return identity status', async () => {
    const result = await identityPlugin.execute({ action: 'status' });
    expect(result).toContain('[IDENTITY]');
  });

  it('should register an identity', async () => {
    const result = await identityPlugin.execute({ action: 'register', session: 254 });
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('v22b');
  });

  it('should support whoami action', async () => {
    const result = await identityPlugin.execute({ action: 'whoami' });
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('v22b');
  });

  it('should list all agents', async () => {
    // First register self
    await identityPlugin.execute({ action: 'register', session: 254 });
    
    const result = await identityPlugin.execute({ action: 'list' });
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('v22b');
  });

  it('should add an achievement', async () => {
    // First register self
    await identityPlugin.execute({ action: 'register', session: 254 });
    
    const result = await identityPlugin.execute({
      action: 'achievement',
      achievement: 'Test achievement'
    });
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('Test achievement');
  });

  it('should record a handoff', async () => {
    // First register self with session 254
    await identityPlugin.execute({ action: 'register', session: 254 });
    
    const result = await identityPlugin.execute({
      action: 'handoff',
      toSession: 255,
      notes: 'Test handoff'
    });
    expect(result).toContain('[IDENTITY]');
    expect(result).toContain('255');
    expect(result).toContain('Test handoff');
  });
});
