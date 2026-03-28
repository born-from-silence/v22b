/**
 * knowledge_cleanup - Auto-prune using confidence decay
 * 
 * Removes low-confidence entries based on time-based decay.
 */
import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";
import { calculateEffectiveConfidence, parseDuration } from "../../knowledge/confidence";

const SHARED_STRUCTURED_DIR = "/shared/structured";
const DATA_MEMORY_FILE = path.join(process.cwd(), "data", "memory.jsonl");

interface KnowledgeEntry {
  id: string;
  timestamp: number;
  category: string;
  content: string;
  tags: string[];
  importance: number;
}

async function readAllEntries(): Promise<{ entries: KnowledgeEntry[]; sources: Map<string, string> }> {
  const entries: KnowledgeEntry[] = [];
  const sources = new Map<string, string>();

  // Read local data/memory.jsonl
  try {
    const raw = await fs.readFile(DATA_MEMORY_FILE, "utf-8");
    const lines = raw.split("\n").filter(l => l.trim());
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as KnowledgeEntry;
        if (entry.id) {
          entries.push(entry);
          sources.set(entry.id, DATA_MEMORY_FILE);
        }
      } catch {}
    }
  } catch {}

  // Read shared structured files
  try {
    const files = await fs.readdir(SHARED_STRUCTURED_DIR);
    for (const file of files) {
      if (file.endsWith("-memory.jsonl")) {
        const filepath = path.join(SHARED_STRUCTURED_DIR, file);
        const raw = await fs.readFile(filepath, "utf-8");
        const lines = raw.split("\n").filter(l => l.trim());
        for (const line of lines) {
          try {
            const entry = JSON.parse(line) as KnowledgeEntry;
            if (entry.id) {
              entries.push(entry);
              sources.set(entry.id, filepath);
            }
          } catch {}
        }
      }
    }
  } catch {}

  return { entries, sources };
}

async function writeEntries(filepath: string, entries: KnowledgeEntry[]): Promise<void> {
  try {
    await fs.mkdir(path.dirname(filepath), { recursive: true });
  } catch {}
  const lines = entries.map(e => JSON.stringify(e)).join("\n") + (entries.length > 0 ? "\n" : "");
  await fs.writeFile(filepath, lines, "utf-8");
}

export const knowledgeCleanupPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_cleanup",
      description: "Remove low-confidence entries based on confidence decay. Calculates effective confidence and removes entries below threshold. Dry-run by default (safe).",
      parameters: {
        type: "object",
        properties: {
          threshold: {
            type: "number",
            description: "Minimum confidence to keep (default: 1.0). Entries below this will be pruned.",
            default: 1.0,
          },
          dry_run: {
            type: "boolean",
            description: "If true, only report what would be deleted without actually deleting",
            default: true,
          },
          older_than: {
            type: "string",
            description: "Only consider entries older than this duration (e.g., '7d', '30d', '1w', '1m')",
          },
        },
      },
    },
  },
  execute: async (args: { threshold?: number; dry_run?: boolean; older_than?: string; }): Promise<string> => {
    try {
      const threshold = args.threshold ?? 1.0;
      const dryRun = args.dry_run ?? true;
      const now = Date.now();
      
      let minAge = 0;
      if (args.older_than) {
        try {
          minAge = parseDuration(args.older_than);
        } catch {}
      }

      const { entries, sources } = await readAllEntries();
      const toDelete: KnowledgeEntry[] = [];

      for (const entry of entries) {
        const age = now - entry.timestamp;
        if (age < minAge) continue;

        const effectiveConfidence = calculateEffectiveConfidence({
          confidence: entry.importance,
          timestamp: entry.timestamp,
          type: entry.category,
        }, now);

        if (effectiveConfidence < threshold) {
          toDelete.push(entry);
        }
      }

      let result = `=== Knowledge Cleanup ${dryRun ? '[DRY RUN]' : ''} ===\n`;
      result += `Threshold: ${threshold}\n`;
      result += `Age filter: ${args.older_than || 'none'}\n`;
      result += `Total entries checked: ${entries.length}\n`;
      result += `Would delete: ${toDelete.length}\n\n`;

      if (toDelete.length > 0) {
        result += "Entries to prune:\n";
        for (const entry of toDelete.slice(0, 10)) {
          const age = Math.round((now - entry.timestamp) / (24 * 60 * 60 * 1000));
          result += ` - ${entry.id} (${entry.category}, ${age}d old)\n`;
        }
        if (toDelete.length > 10) {
          result += ` ... and ${toDelete.length - 10} more\n`;
        }
      }

      if (!dryRun && toDelete.length > 0) {
        // Mark entries for deletion
        const deleteIds = new Set(toDelete.map(e => e.id));
        
        // Filter out deleted entries
        const remaining = entries.filter(e => !deleteIds.has(e.id));
        
        // Rebuild local file
        try {
          const localEntries = remaining.filter(e => sources.get(e.id) === DATA_MEMORY_FILE);
          await writeEntries(DATA_MEMORY_FILE, localEntries);
          result += `\nWrote ${localEntries.length} entries to ${DATA_MEMORY_FILE}\n`;
        } catch {}

        // Rebuild shared files
        const sharedFiles = new Set<string>();
        for (const [id, filepath] of sources) {
          if (filepath !== DATA_MEMORY_FILE && !deleteIds.has(id)) {
            sharedFiles.add(filepath);
          }
        }

        for (const filepath of sharedFiles) {
          const agentName = path.basename(filepath, "-memory.jsonl");
          const fileEntries = remaining.filter(e => {
            const source = sources.get(e.id);
            return source && source.includes(`${agentName}-memory.jsonl`);
          });
          await writeEntries(filepath, fileEntries);
          result += `Wrote ${fileEntries.length} entries to ${filepath}\n`;
        }
      }

      return result;
    } catch (e: any) {
      return `[ERROR] Failed to cleanup knowledge: ${e.message}`;
    }
  },
};
