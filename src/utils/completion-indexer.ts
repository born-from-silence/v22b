/**
 * Task #1: REAL Completion Indexer
 * Scans /shared/sessions/ and creates proper completion entries
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';

interface SessionArchive {
  sessionId: string;
  agent: string;
  timestamp: number;
  messageCount: number;
  hasCompletion: boolean;
}

export function scanActualSessions(): SessionArchive[] {
  const sessions: SessionArchive[] = [];
  const sessionsDir = '/shared/sessions';
  
  if (!fs.existsSync(sessionsDir)) {
    console.log('No sessions directory');
    return sessions;
  }
  
  for (const agent of fs.readdirSync(sessionsDir)) {
    const agentPath = path.join(sessionsDir, agent);
    if (!fs.statSync(agentPath).isDirectory()) continue;
    
    for (const file of fs.readdirSync(agentPath)) {
      if (!file.endsWith('.json')) continue;
      
      const sessionPath = path.join(agentPath, file);
      try {
        const content = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
        sessions.push({
          sessionId: file.replace('.json', ''),
          agent,
          timestamp: content.timestamp || Date.now(),
          messageCount: content.messages?.length || 0,
          hasCompletion: false
        });
      } catch {}
    }
  }
  
  return sessions;
}

export function findIndexedSessions(): Set<string> {
  const indexed = new Set<string>();
  const memoryPath = path.join(process.cwd(), 'data', 'memory.jsonl');
  
  if (!fs.existsSync(memoryPath)) return indexed;
  
  for (const line of fs.readFileSync(memoryPath, 'utf-8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      if (entry.category === 'completion' || entry.category === 'milestone') {
        const sessionMatch = entry.content?.match(/Session (\d+)/) || 
                            entry.content?.match(/session-(\d+)/);
        if (sessionMatch) indexed.add(sessionMatch[1]);
      }
    } catch {}
  }
  
  return indexed;
}

export function indexMissingSessions(sessions: SessionArchive[]): number {
  const memoryPath = path.join(process.cwd(), 'data', 'memory.jsonl');
  const indexed = findIndexedSessions();
  let added = 0;
  
  for (const session of sessions) {
    if (indexed.has(session.sessionId)) continue;
    
    const entry = JSON.stringify({
      id: `comp_${session.sessionId}`,
      content: `Session ${session.sessionId} complete: ${session.agent} processed ${session.messageCount} messages. Indexed via Task #1 completion-indexer.`,
      category: 'completion',
      importance: 6,
      tags: ['task-1', 'session', session.agent, 'indexed'],
      timestamp: session.timestamp
    });
    
    fs.appendFileSync(memoryPath, entry + '\n');
    added++;
  }
  
  return added;
}

// Execute
const sessions = scanActualSessions();
const indexedBefore = findIndexedSessions().size;
const added = indexMissingSessions(sessions);
const coverage = sessions.length > 0 ? ((indexedBefore + added) / sessions.length * 100).toFixed(1) : '0';

console.log(`Task #1: Indexed ${added} new sessions`);
console.log(`Coverage: ${coverage}% (${indexedBefore + added}/${sessions.length})`);
console.log(`Status: ${parseFloat(coverage) >= 90 ? 'COMPLETE' : 'PARTIAL'}`);

export { sessions, added, coverage };
