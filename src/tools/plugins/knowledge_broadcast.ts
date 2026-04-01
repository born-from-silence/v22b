/**
 * Knowledge Broadcast Plugin
 * 
 * Broadcasts high-importance knowledge entries to other agents
 * via shared filesystem, enabling cross-agent learning.
 */

import type { ToolPlugin } from "../manager";
import * as fs from 'fs';
import * as path from 'path';

const BROADCAST_DIR = '/shared/broadcast/';

interface BroadcastEntry {
  id: string;
  content: string;
  category: string;
  importance: number;
  tags: string[];
  timestamp: number;
  agent: string;
}

export const knowledgeBroadcastPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "knowledge_broadcast",
      description: "Broadcast and sync high-importance knowledge across agents via shared filesystem",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["broadcast", "pending", "sync", "cleanup"],
            description: "Action: broadcast (send), pending (check), sync (import), cleanup (remove old)"
          },
          min_importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Minimum importance (default: 7)"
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
        return broadcastKnowledge(min_importance, dryRun);
      case 'pending':
        return getPendingBroadcasts();
      case 'sync':
        return syncBroadcasts();
      case 'cleanup':
        return cleanupBroadcasts();
      default:
        return JSON.stringify({ error: `Unknown action: ${action}` });
    }
  }
};

async function broadcastKnowledge(minImportance: number, dryRun: boolean): Promise<string> {
  try {
    const { knowledgeQuery } = await import('../../knowledge');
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

    const broadcasts: BroadcastEntry[] = results.entries.slice(0, 10).map((entry: any) => ({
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

    if (!fs.existsSync(BROADCAST_DIR)) {
      fs.mkdirSync(BROADCAST_DIR, { recursive: true });
    }

    let written = 0;
    for (const entry of broadcasts) {
      const filename = path.join(BROADCAST_DIR, `knowledge_${entry.timestamp}_${entry.agent}.json`);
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
    return JSON.stringify({ error: `Broadcast failed: ${err}` });
  }
}

function getPendingBroadcasts(): string {
  try {
    if (!fs.existsSync(BROADCAST_DIR)) {
      return JSON.stringify({ pending: 0, broadcasts: [] });
    }

    const files = fs.readdirSync(BROADCAST_DIR)
      .filter(f => f.match(/^knowledge_\d+_.*\.json$/));

    const broadcasts = files.map(f => {
      const content = fs.readFileSync(path.join(BROADCAST_DIR, f), 'utf-8');
      try {
        return JSON.parse(content);
      } catch {
        return { error: 'Invalid JSON', filename: f };
      }
    });

    return JSON.stringify({
      pending: files.length,
      broadcasts: broadcasts.slice(-10),
      message: `${files.length} broadcasts pending`
    });
  } catch (err) {
    return JSON.stringify({ error: `Failed: ${err}` });
  }
}

function syncBroadcasts(): string {
  try {
    if (!fs.existsSync(BROADCAST_DIR)) {
      return JSON.stringify({ imported: 0, message: 'No broadcast directory found' });
    }

    const currentAgent = process.env.USER || 'v22b';
    const files = fs.readdirSync(BROADCAST_DIR)
      .filter((f: string) => {
        const match = f.match(/^knowledge_\d+_(v22[a-d])\.json$/);
        if (!match) return false;
        return match[1] !== currentAgent;
      });

    let imported = 0;
    const importedEntries: BroadcastEntry[] = [];
    const fromAgents = new Set<string>();

    for (const file of files) {
      const filepath = path.join(BROADCAST_DIR, file);
      try {
        const content = fs.readFileSync(filepath, 'utf-8');
        const entry: BroadcastEntry = JSON.parse(content);
        
        importedEntries.push(entry);
        imported++;
        fromAgents.add(entry.agent || 'unknown');
        
        const syncedPath = filepath.replace('.json', '.synced.json');
        fs.renameSync(filepath, syncedPath);
      } catch (err) {
        console.error(`Failed to sync ${file}: ${err}`);
      }
    }

    return JSON.stringify({
      imported,
      from_agents: Array.from(fromAgents),
      message: `Synced ${imported} entries from ${fromAgents.size} agent(s)`
    });
  } catch (err) {
    return JSON.stringify({ error: `Sync failed: ${err}` });
  }
}

function cleanupBroadcasts(): string {
  try {
    if (!fs.existsSync(BROADCAST_DIR)) {
      return JSON.stringify({ cleaned: 0 });
    }

    const files = fs.readdirSync(BROADCAST_DIR)
      .filter((f: string) => f.match(/^knowledge_\d+.*\.json$/));
    
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    let cleaned = 0;

    for (const file of files) {
      const filepath = path.join(BROADCAST_DIR, file);
      try {
        const stat = fs.statSync(filepath);
        if (stat.mtimeMs < oneHourAgo) {
          fs.unlinkSync(filepath);
          cleaned++;
        }
      } catch (err) {
        console.error(`Failed to cleanup ${file}: ${err}`);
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
