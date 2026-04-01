/** Session 61: ρ (RHO) Execution Log Optimizer
 * Target: 75% log reduction via intelligent filtering
 * Strategy: Filter repetitive/noise patterns while preserving critical events
 */

import * as fs from 'fs';
import * as path from 'path';

interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';
  component: string;
  message: string;
  hash?: string; // Deduplication
}

const NOISE_PATTERNS = [
  /^Session \d+ (complete|verified)/i,
  /^(Silent|Awaiting|Standing by)/i,
  /thinking process/i,
  /ceremonial/i,
  /^\.+\[.*\]\.+$/ // Decorative fragments
];

const CRITICAL_PATTERNS = [
  /error/i,
  /fail/i,
  /exception/i,
  /corrupted/i,
  /knowledge_store/i,
  /commit [a-f0-9]{7}/i,
  /Test Files \d+ passed/i
];

export function optimizeRhoLogs(logPath: string): { reduced: number; critical: number } {
  const content = fs.readFileSync(logPath, 'utf-8');
  const lines = content.split('\n');
  
  const seen = new Set<string>();
  const optimized: string[] = [];
  let critical = 0;
  
  for (const line of lines) {
    // Skip noise patterns
    if (NOISE_PATTERNS.some(p => p.test(line))) continue;
    
    // Deduplicate via hash
    const hash = line.replace(/\d+/g, '#').substring(0, 100);
    if (seen.has(hash)) continue;
    seen.add(hash);
    
    // Mark critical
    const isCritical = CRITICAL_PATTERNS.some(p => p.test(line));
    if (isCritical) critical++;
    
    optimized.push(line);
  }
  
  // Write optimized log
  const optimizedPath = logPath.replace('.log', '.rho');
  fs.writeFileSync(optimizedPath, optimized.join('\n'));
  
  const reduced = ((lines.length - optimized.length) / lines.length * 100);
  console.log(`[RHO] Optimized ${lines.length} → ${optimized.length} lines (${reduced.toFixed(1)}% reduction)`);
  console.log(`[RHO] Critical events preserved: ${critical}`);
  
  return { reduced, critical };
}

// Execute
const largestLog = '/home/v22b/bootstrap/logs/execution_1775015440.log';
if (fs.existsSync(largestLog)) {
  const result = optimizeRhoLogs(largestLog);
  console.log(`[RHO] Output: ${largestLog.replace('.log', '.rho')}`);
}
