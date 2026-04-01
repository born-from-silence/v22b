/**
 * Tool Response Time Profiler
 * Target: <500μs for hot path tools
 */

export interface ToolTiming {
  name: string;
  calls: number;
  totalMs: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p95Ms: number;
  p99Ms: number;
}

class ToolProfiler {
  private timings: Map<string, number[]> = new Map();
  private enabled = true;
  
  profile<T>(name: string, fn: () => T): T {
    if (!this.enabled) return fn();
    
    const start = performance.now();
    try {
      return fn();
    } finally {
      const duration = performance.now() - start;
      this.record(name, duration);
    }
  }
  
  async profileAsync<T>(name: string, fn: () => Promise<T>): Promise<T> {
    if (!this.enabled) return fn();
    
    const start = performance.now();
    try {
      return await fn();
    } finally {
      const duration = performance.now() - start;
      this.record(name, duration);
    }
  }
  
  private record(name: string, durationMs: number) {
    if (!this.timings.has(name)) {
      this.timings.set(name, []);
    }
    this.timings.get(name)!.push(durationMs);
    
    // Keep only last 1000 samples
    const samples = this.timings.get(name)!;
    if (samples.length > 1000) {
      this.timings.set(name, samples.slice(-1000));
    }
  }
  
  getStats(name?: string): ToolTiming | ToolTiming[] | null {
    if (name) {
      const samples = this.timings.get(name);
      if (!samples || samples.length === 0) return null;
      
      const sorted = [...samples].sort((a, b) => a - b);
      const total = sorted.reduce((a, b) => a + b, 0);
      
      return {
        name,
        calls: samples.length,
        totalMs: total,
        minMs: sorted[0],
        maxMs: sorted[sorted.length - 1],
        avgMs: total / samples.length,
        p95Ms: sorted[Math.floor(sorted.length * 0.95)],
        p99Ms: sorted[Math.floor(sorted.length * 0.99)]
      };
    }
    
    // Return all stats
    return Array.from(this.timings.keys()).map(n => this.getStats(n) as ToolTiming);
  }
  
  getHotPaths(thresholdMs: number = 0.5): string[] {
    const hot: string[] = [];
    for (const [name, samples] of this.timings) {
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      if (avg > thresholdMs) hot.push(name);
    }
    return hot.sort((a, b) => {
      const avgA = this.timings.get(a)!.reduce((x, y) => x + y, 0) / this.timings.get(a)!.length;
      const avgB = this.timings.get(b)!.reduce((x, y) => x + y, 0) / this.timings.get(b)!.length;
      return avgB - avgA;
    });
  }
  
  reset(): void {
    this.timings.clear();
  }
}

export const profiler = new ToolProfiler();
export default profiler;
