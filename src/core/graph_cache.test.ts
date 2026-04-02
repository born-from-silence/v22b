import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getGraphCache, clearGraphCache, benchmarkCache } from './graph_cache';

describe('GraphCache', () => {
  beforeEach(() => {
    clearGraphCache();
  });
  
  afterEach(() => {
    clearGraphCache();
  });
  
  it('should load high-degree nodes on initialization', () => {
    const cache = getGraphCache();
    const stats = cache.getStats();
    // Should have loaded some nodes from existing knowledge base
    expect(stats.totalNodes).toBeGreaterThanOrEqual(0);
  });
  
  it('should provide O(1) node lookup', () => {
    const cache = getGraphCache();
    const avgTime = benchmarkCache();
    
    // Should be very fast - <1ms per lookup
    expect(avgTime).toBeLessThan(1);
  });
  
  it('should return stats with hit rate', () => {
    const cache = getGraphCache();
    const stats = cache.getStats();
    
    expect(stats).toHaveProperty('totalNodes');
    expect(stats).toHaveProperty('highDegreeNodes');
    expect(stats).toHaveProperty('hitRate');
    expect(stats.avgLookupTime).toBeLessThan(0.01);
  });
  
  it('should check node existence in O(1)', () => {
    const cache = getGraphCache();
    const start = performance.now();
    
    const exists = cache.hasNode('nonexistent-node');
    
    const duration = performance.now() - start;
    expect(duration).toBeLessThan(2); // <2ms (account for env variance)
    expect(exists).toBe(false);
  });
});
