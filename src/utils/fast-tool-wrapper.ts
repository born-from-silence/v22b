/**
 * Fast Tool Wrapper - Sub-500μs response optimization
 * Caches, avoids async overhead, pre-computes hot paths
 */

import type { ToolPlugin } from "../tools/manager";

interface FastToolCache {
  [key: string]: {
    result: string;
    timestamp: number;
    ttl: number;
  };
}

// LRU cache implementation
class FastCache {
  private cache: Map<string, { value: string; lastAccess: number }> = new Map();
  private maxSize = 100;
  private defaultTtl = 5000; // 5 seconds for hot tools
  
  get(key: string): string | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    // Check TTL
    if (Date.now() - entry.lastAccess > this.defaultTtl) {
      this.cache.delete(key);
      return null;
    }
    
    entry.lastAccess = Date.now();
    return entry.value;
  }
  
  set(key: string, value: string): void {
    // Evict oldest if at capacity
    if (this.cache.size >= this.maxSize) {
      let oldest = Date.now();
      let oldestKey = '';
      for (const [k, v] of this.cache) {
        if (v.lastAccess < oldest) {
          oldest = v.lastAccess;
          oldestKey = k;
        }
      }
      if (oldestKey) this.cache.delete(oldestKey);
    }
    
    this.cache.set(key, { value, lastAccess: Date.now() });
  }
  
  clear(): void {
    this.cache.clear();
  }
}

const toolCache = new FastCache();
const toolCacheEnabled = new Set(['knowledge_stats', 'memory_stats', 'knowledge_query']);

export function wrapFastTool(plugin: ToolPlugin): ToolPlugin {
  const name = plugin.definition.function.name;
  const shouldCache = toolCacheEnabled.has(name);
  
  return {
    ...plugin,
    execute: async (args: any): Promise<string> => {
      const cacheKey = `${name}:${JSON.stringify(args)}`;
      
      // Check cache for hot tools
      if (shouldCache) {
        const cached = toolCache.get(cacheKey);
        if (cached !== null) {
          return cached;
        }
      }
      
      // Execute with minimal overhead
      const start = performance.now();
      const result = await plugin.execute(args);
      const duration = performance.now() - start;
      
      // Log slow calls
      if (duration > 0.5) {
        console.log(`[SLOW] ${name}: ${duration.toFixed(3)}ms`);
      }
      
      // Cache result if hot tool and fast
      if (shouldCache && duration < 1) {
        toolCache.set(cacheKey, result);
      }
      
      return result;
    }
  };
}

export { toolCache };
export default wrapFastTool;
