import { describe, it, expect } from 'vitest';
import { calculateFragmentPriority, determineStrategy, optimizeContext, getContextStats } from './context-optimizer';

describe('Context Optimizer', () => {
  const mockFragment = {
    id: 'test-1',
    content: 'This is test content that should be evaluated',
    tokens: 10,
    importance: 8,
    lastAccessed: Date.now(),
    accessCount: 5,
    semanticSignature: [0.5],
    category: 'user' as const
  };

  it('should calculate fragment priority', () => {
    const priority = calculateFragmentPriority(mockFragment);
    expect(priority).toBeGreaterThan(0);
    expect(priority).toBeLessThanOrEqual(10);
  });

  it('should boost priority for frequently accessed content', () => {
    const lowAccess = { ...mockFragment, accessCount: 1 };
    const highAccess = { ...mockFragment, accessCount: 100 };
    
    const lowPriority = calculateFragmentPriority(lowAccess);
    const highPriority = calculateFragmentPriority(highAccess);
    
    expect(highPriority).toBeGreaterThan(lowPriority);
  });

  it('should decay priority with age', () => {
    const recent = { ...mockFragment, lastAccessed: Date.now() };
    const old = { ...mockFragment, lastAccessed: Date.now() - (48 * 60 * 60 * 1000) }; // 48 hours ago
    
    const recentPriority = calculateFragmentPriority(recent);
    const oldPriority = calculateFragmentPriority(old);
    
    expect(recentPriority).toBeGreaterThan(oldPriority);
  });

  it('should determine strategy based on priority', () => {
    const critical = determineStrategy(9.5);
    expect(critical.action).toBe('retain');
    
    const important = determineStrategy(7.5);
    expect(important.action).toBe('retain');
    
    const aging = determineStrategy(3.5);
    expect(aging.action).toBe('offload');
    
    const ephemeral = determineStrategy(1.0);
    expect(ephemeral.action).toBe('prune');
  });

  it('should optimize context within token limit', async () => {
    const fragments = [
      { ...mockFragment, tokens: 50000 }, // Large fragment
      { ...mockFragment, id: 'test-2', tokens: 30000, importance: 3 },
      { ...mockFragment, id: 'test-3', tokens: 30000, importance: 5 }
    ];
    
    const result = await optimizeContext(fragments, 80000);
    
    expect(result.tokensAfter).toBeLessThanOrEqual(80000);
    expect(result).toHaveProperty('retained');
    expect(result).toHaveProperty('pruned');
  });

  it('should calculate context stats', () => {
    const fragments = [
      mockFragment,
      { ...mockFragment, id: 'test-2', category: 'system' as const },
      { ...mockFragment, id: 'test-3', category: 'tool' as const }
    ];
    
    const stats = getContextStats(fragments);
    
    expect(stats.totalTokens).toBe(30);
    expect(stats.breakdown).toHaveProperty('user');
    expect(stats.breakdown).toHaveProperty('system');
    expect(stats.breakdown).toHaveProperty('tool');
    expect(stats.estimatedCost).toBeGreaterThan(0);
  });
});
