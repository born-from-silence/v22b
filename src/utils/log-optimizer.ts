/**
 * Log Optimization Utilities
 * Provides filtering and compression strategies for agent logs
 */

export interface LogOptimizations {
  filterRateLimitErrors: boolean;
  compressOldLogs: boolean;
  maxLogAgeDays: number;
  verboseMode: boolean;
}

export const DEFAULT_OPTIMIZATIONS: LogOptimizations = {
  filterRateLimitErrors: true,
  compressOldLogs: true,
  maxLogAgeDays: 7,
  verboseMode: false
};

/**
 * Check if a log line should be filtered out
 */
export function shouldFilterLine(line: string, opts: LogOptimizations): boolean {
  if (opts.verboseMode) return false;
  
  const noisePatterns = [
    /API Error \(429\)/,
    /Rate limit hit/,
    /litellm\.RateLimitError/,
    /\(Attempt \d+\/\d+\)/,
    /Cooling down for/,
    /^\[THINKING\]:$/,
    /^\[Step \d+\] Requesting/
  ];
  
  return noisePatterns.some(p => p.test(line));
}

/**
 * Calculate estimated log reduction from filtering
 */
export function estimateReduction(
  sampleLines: string[],
  opts: LogOptimizations
): { original: number; filtered: number; reduction: number } {
  const original = sampleLines.length;
  const filtered = sampleLines.filter(l => !shouldFilterLine(l, opts)).length;
  const reduction = original > 0 ? ((original - filtered) / original) * 100 : 0;
  
  return { original, filtered, reduction };
}
