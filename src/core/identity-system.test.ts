import { describe, it, expect, afterEach } from 'vitest';
import { 
  registerIdentity,
  loadIdentity,
  addAchievement,
  listAgents,
  getAgentIdentityPath,
  ensureIdentityInfrastructure
} from './identity-system';
import { existsSync, rmdirSync, readdirSync, unlinkSync } from 'fs';
import { join } from 'path';

describe('Identity System', () => {
  // Clean up after each test
  afterEach(() => {
    const testDir = '/shared/identity/test-agent-123';
    if (existsSync(testDir)) {
      for (const file of readdirSync(testDir)) {
        unlinkSync(join(testDir, file));
      }
      rmdirSync(testDir);
    }
  });

  it('should be importable', () => {
    expect(typeof registerIdentity).toBe('function');
    expect(typeof loadIdentity).toBe('function');
    expect(typeof listAgents).toBe('function');
    expect(typeof ensureIdentityInfrastructure).toBe('function');
  });

  it('should generate correct identity path', () => {
    const path = getAgentIdentityPath('v22b');
    expect(path).toContain('/shared/identity/v22b');
  });

  it('should register a new identity', () => {
    const identity = registerIdentity('test-agent-123', ['testing', 'identity-system']);
    expect(identity.name).toBe('test-agent-123');
    expect(identity.capabilities).toContain('testing');
    expect(identity.status).toBe('active');
    expect(identity.contact.inbox).toBe('/shared/inbox/test-agent-123/');
  });

  it('should load registered identity', () => {
    registerIdentity('test-agent-123', ['testing']);
    const data = loadIdentity('test-agent-123');
    expect(data).not.toBeNull();
    expect(data?.identity.name).toBe('test-agent-123');
    expect(data?.continuity.achievements).toEqual([]);
  });

  it('should return null for non-existent identity', () => {
    const data = loadIdentity('non-existent-agent-xyz');
    expect(data).toBeNull();
  });

  it('should add achievement', () => {
    registerIdentity('test-agent-123', ['testing']);
    const result = addAchievement('test-agent-123', 'Test achievement added');
    expect(result).toBe(true);
    
    const data = loadIdentity('test-agent-123');
    expect(data?.continuity.achievements.length).toBe(1);
    expect(data?.continuity.achievements[0]).toContain('Test achievement added');
  });

  it('should return false for non-existent agent achievement', () => {
    const result = addAchievement('non-existent', 'Achievement');
    expect(result).toBe(false);
  });

  it('should list registered agents', () => {
    registerIdentity('test-agent-123', ['testing']);
    const agents = listAgents();
    expect(agents).toContain('test-agent-123');
  });

  it('should update existing identity', () => {
    // First registration
    registerIdentity('test-agent-123', ['testing'], 1);
    const data1 = loadIdentity('test-agent-123');
    expect(data1?.identity.firstSession).toBe(1);
    
    // Second registration with updates
    registerIdentity('test-agent-123', ['updated-capability'], 2);
    const data2 = loadIdentity('test-agent-123');
    expect(data2?.identity.capabilities).toContain('updated-capability');
  });
});
