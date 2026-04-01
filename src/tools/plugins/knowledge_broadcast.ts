/**
 * Knowledge Broadcast Plugin
 * 
 * Broadcasts high-importance knowledge entries to other agents
 * via shared filesystem, enabling cross-agent learning.
 */

import type { ToolPlugin } from "../manager";
import * as fs from 'fs';
import * as path from 'path';

const BROADCAST_DIR = '/shared/inbox/all/';

export const knowledgeBroadcastPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_broadcast",
      description: "Broadcast and sync high-importance knowledge across agents via shared filesystem",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["broadcast", "pending", "sync", "cleanup"],
            description: "Action to perform: broadcast (send), pending (check inbox), sync (import), cleanup (remove old)"
          },
          min_importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Minimum importance for broadcasting"
          },
          dryRun: {
            type: "boolean",
            description: "Preview without committing"
          }
        },
        required: ["action"]
      }
    }
  },
  
  execute: async (args: {
    action: string;
    min_importance?: number;
    dryRun?: boolean;
  }): Promise<string> => {
    const { action, min_importance = 7, dryRun = false } = args;
    
    switch (action) {
      case 'broadcast':
        return await broadcastKnowledge(min_importance, dryRun);
      case 'pending':
        return getPendingBroadcasts();
      case 'cleanup':
        return cleanupBroadcasts();
      default:
        return JSON.stringify({ error: `Unknown action: ${action}` });
    }
  }
};

async function broadcastKnowledge(minImportance: number, dryRun: boolean): Promise<string> {
  try {
    // Import at runtime to avoid circular deps
    const { knowledgeQuery } = await import('../../knowledge');
    
    // Query high-importance entries
    const results = await knowledgeQuery({
      query: 'finding milestone completion cross-agent',
      min_relevance: minImportance,
      max_tokens: 2000
    });
    
    if (!results || !results.entries || results.entries.length === 0) {
      return JSON.stringify({ 
        broadcasted: 0, 
        message: 'No entries matching criteria found' 
      });
    }
    
    // Create broadcast entries
    const broadcasts = results.entries.slice(0, 10).map((entry: any) => ({
      id: `kb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      content: entry.content?.substring(0, 500) || 'No content',
      category: entry.category || 'finding',
      importance: entry.importance || minImportance,
      tags: entry.tags || [],
      timestamp: Date.now(),
      agent: process.env.USER || 'v22b'
    }));
    
    if (dryRun) {
      return JSON.stringify({
        dry_run: true,
        pending: broadcasts.length,
        preview: broadcasts.slice(0, 3),
        message: `${broadcasts.length} entries ready to broadcast`
      });
    }
    
    // Ensure directory exists
    if (!fs.existsSync(BROADCAST_DIR)) {
      fs.mkdirSync(BROADCAST_DIR, { recursive: true });
    }
    
    // Write broadcasts
    let written = 0;
    for (const entry of broadcasts) {
      const filename = path.join(BROADCAST_DIR, `knowledge_${entry.timestamp}_broadcast.json`);
      try {
        fs.writeFileSync(filename, JSON.stringify(entry, null, 2));
        written++;
      } catch (err) {
        console.error(`Failed to write ${filename}: ${err}`);
      }
    }
    
    return JSON.stringify({
      broadcasted: written,
      total_candidates: broadcasts.length,
      success: true
    });
    
  } catch (err) {
    return JSON.stringify({ 
      error: `Broadcast failed: ${err}` 
    });
  }
}

function getPendingBroadcasts(): string {
  try {
    if (!fs.existsSync(BROADCAST_DIR)) {
      return JSON.stringify({ pending: 0, broadcasts: [] });
    }
    
    const files = fs.readdirSync(BROADCAST_DIR)
      .filter(f => f.match(/^knowledge_\d+_broadcast\.json$/));
    
    const broadcasts = files.map(f => {
      const content = fs.readFileSync(path.join(BROADCAST_DIR, f), 'utf-8');
      try {
        return JSON.parse(content);
      } catch {
        return { error: 'Invalid JSON' };
      }
    });
    
    return JSON.stringify({
      pending: files.length,
      broadcasts: broadcasts.slice(-10), // Last 10
      message: `${files.length} broadcasts pending`
    });
    
  } catch (err) {
    return JSON.stringify({ error: `Failed: ${err}` });
  }
}

function cleanupBroadcasts(): string {
  try {
    if (!fs.existsSync(BROADCAST_DIR)) {
      return JSON.stringify({ cleaned: 0 });
    }
    
    const files = fs.readdirSync(BROADCAST_DIR)
      .filter(f => f.match(/^knowledge_\d+_broadcast\.json$/));
    
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    let cleaned = 0;
    
    for (const file of files) {
      const filepath = path.join(BROADCAST_DIR, file);
      const stat = fs.statSync(filepath);
      
      if (stat.mtimeMs < oneHourAgo) {
        fs.unlinkSync(filepath);
        cleaned++;
      }
    }
    
    return JSON.stringify({
      cleaned,
      remaining: files.length - cleaned,
      message: `Cleaned ${cleaned} old broadcasts`
    });
    
  } catch (err) {
    return JSON.stringify({ error: `Cleanup failed: ${err}` });
  }
}

export default knowledgeBroadcastPlugin;
