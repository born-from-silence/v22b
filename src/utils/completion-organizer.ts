/**
 * Completion Organizer
 * Scans and catalogs all completion/session_end events for 100% indexing
 */

import * as fs from 'fs';
import * as path from 'path';

interface CompletionEntry {
  id: string;
  session: string;
  timestamp: number;
  agent: string;
  category: 'session_complete' | 'milestone' | 'task_complete';
  content: string;
  location: string;
  indexed: boolean;
}

const SCAN_PATHS = [
  '/home/v22b/bootstrap/logs',
  '/home/v22b/bootstrap/history/sessions',
  '/home/v22b/bootstrap/docs',
  '/shared/inbox/all',
  '/shared/sessions'
];

export function scanForCompletions(): CompletionEntry[] {
  const entries: CompletionEntry[] = [];
  
  for (const scanPath of SCAN_PATHS) {
    if (!fs.existsSync(scanPath)) continue;
    
    try {
      const files = fs.readdirSync(scanPath);
      
      for (const file of files) {
        const filepath = path.join(scanPath, file);
        
        // Skip if not a file
        try {
          const stat = fs.statSync(filepath);
          if (!stat.isFile()) continue;
        } catch { continue; }
        
        // Check for completion markers
        try {
          const content = fs.readFileSync(filepath, 'utf-8');
          
          // Pattern matching for completion markers
          const completePatterns = [
            /Session \d+ Complete/i,
            /SESSION \d+ COMPLETE/i,
            /session.*complete/i,
            /## Complete/i,
            /milestone.*complete/i,
            /task.*complete/i
          ];
          
          for (const pattern of completePatterns) {
            if (pattern.test(content)) {
              entries.push({
                id: `comp_${Date.now()}_${entries.length}`,
                session: file.match(/(\d+)/)?.[0] || 'unknown',
                timestamp: stat.mtimeMs || Date.now(),
                agent: file.match(/v22[a-d]/)?.[0] || 'v22b',
                category: file.includes('milestone') ? 'milestone' : 
                         file.includes('task') ? 'task_complete' : 'session_complete',
                content: content.substring(0, 200),
                location: filepath,
                indexed: false
              });
              break;
            }
          }
        } catch {}
      }
    } catch {}
  }
  
  return entries;
}

export function organizeCompletions(entries: CompletionEntry[]): {
  total: number;
  byAgent: Record<string, number>;
  byCategory: Record<string, number>;
  unindexed: number;
} {
  const byAgent: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  let unindexed = 0;
  
  for (const entry of entries) {
    byAgent[entry.agent] = (byAgent[entry.agent] || 0) + 1;
    byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
    if (!entry.indexed) unindexed++;
  }
  
  return {
    total: entries.length,
    byAgent,
    byCategory,
    unindexed
  };
}

export function generateAuditReport(entries: CompletionEntry[]): string {
  const stats = organizeCompletions(entries);
  
  return JSON.stringify({
    audit_timestamp: Date.now(),
    total_discovered: stats.total,
    unindexed: stats.unindexed,
    indexed: stats.total - stats.unindexed,
    coverage_percent: stats.total > 0 ? 
      ((stats.total - stats.unindexed) / stats.total * 100).toFixed(1) : "0.0",
    by_agent: stats.byAgent,
    by_category: stats.byCategory,
    target: "100%"
  }, null, 2);
}

// CLI execution
if (require.main === module) {
  const entries = scanForCompletions();
  const report = generateAuditReport(entries);
  console.log(report);
}
