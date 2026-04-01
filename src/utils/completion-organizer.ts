/**
 * Completion Organizer
 * Scans and catalogs all completion/session_end events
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
  '/shared/sessions',
  '/home/v22b/bootstrap/data'
];

export function scanForCompletions(): CompletionEntry[] {
  const entries: CompletionEntry[] = [];
  
  for (const scanPath of SCAN_PATHS) {
    if (!fs.existsSync(scanPath)) continue;
    
    try {
      const files = fs.readdirSync(scanPath);
      
      for (const file of files) {
        const filepath = path.join(scanPath, file);
        let fileStat: fs.Stats | null = null;
        
        // Skip if not a file
        try {
          fileStat = fs.statSync(filepath);
          if (!fileStat.isFile()) continue;
        } catch {
          continue;
        }
        
        // Check for completion markers
        try {
          const content = fs.readFileSync(filepath, 'utf-8');
          
          const completePatterns = [
            /Session \d+ Complete/i,
            /SESSION \d+ COMPLETE/i,
            /session.*complete/i,
            /## Complete/i
          ];
          
          for (const pattern of completePatterns) {
            if (pattern.test(content)) {
              entries.push({
                id: `comp_${Date.now()}_${entries.length}`,
                session: file.match(/(\d+)/)?.[0] || 'unknown',
                timestamp: fileStat?.mtimeMs || Date.now(),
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

// Execute
const entries = scanForCompletions();
console.log(`[Completion Organizer] Found ${entries.length} completion entries`);
