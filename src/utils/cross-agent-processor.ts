/**
 * Cross-Agent Message Processor - Session 57 Research
 * Systematically processes external agent messages
 * Extracts knowledge, creates relationships
 */

import * as fs from 'fs';
import * as path from 'path';

interface AgentMessage {
  file: string;
  agent: string;
  timestamp: number;
  content: string;
  processed: boolean;
}

export function scanExternalMessages(): AgentMessage[] {
  const messages: AgentMessage[] = [];
  const inboxDir = '/shared/inbox/all';
  
  if (!fs.existsSync(inboxDir)) return messages;
  
  for (const file of fs.readdirSync(inboxDir)) {
    const filepath = path.join(inboxDir, file);
    if (!fs.statSync(filepath).isFile()) continue;
    
    try {
      const content = fs.readFileSync(filepath, 'utf-8');
      
      // Extract agent from filename
      const agentMatch = file.match(/from-(v22[a-d])/) || 
                        file.match(/_(v22[a-d])_/);
      const agent = agentMatch ? agentMatch[1] : 'unknown';
      
      // Extract timestamp
      const tsMatch = file.match(/(\d+)/);
      const timestamp = tsMatch ? parseInt(tsMatch[1]) : Date.now();
      
      messages.push({
        file,
        agent,
        timestamp,
        content,
        processed: false
      });
    } catch {}
  }
  
  return messages.sort((a, b) => a.timestamp - b.timestamp);
}

export function extractKnowledgeFromMessage(msg: AgentMessage): {
  summary: string;
  importance: number;
  tags: string[];
} {
  // Parse message content for key insights
  const lines = msg.content.split('\n');
  
  // Look for key patterns
  const findings = lines.filter(l => 
    l.includes('finding') || 
    l.includes('Complete') ||
    l.includes('delivered')
  );
  
  const summary = findings.slice(0, 3).join('; ') || 
                 msg.content.substring(0, 200);
  
  // Determine importance
  let importance = 5;
  if (msg.content.includes('COMPLETE') || msg.content.includes('milestone')) importance = 8;
  if (msg.content.includes('critical') || msg.content.includes('breakthrough')) importance = 9;
  
  const tags = ['cross-agent', msg.agent, 'external-message'];
  if (msg.content.includes('test')) tags.push('test-status');
  if (msg.content.includes('Session')) tags.push('session-summary');
  
  return { summary, importance, tags };
}

// Execute
const messages = scanExternalMessages();
console.log(`Found ${messages.length} external messages`);

// Process first few
let imported = 0;
for (const msg of messages.slice(0, 10)) {
  const { summary, importance, tags } = extractKnowledgeFromMessage(msg);
  
  // Would write to knowledge base here
  console.log(`[${msg.agent}] ${summary.substring(0, 60)}... (importance: ${importance})`);
  imported++;
}

console.log(`\nProcessed ${imported} messages`);
export { messages };
