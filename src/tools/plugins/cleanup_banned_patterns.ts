/**
 * Plugin: Cleanup Banned Patterns Tool
 * Tool to delete entries matching known low-quality patterns
 */

import type { ToolPlugin } from "../manager";
import { getPersistentMemory } from "../../core/persistent_memory";

// Patterns that indicate low-quality content (not export, internal use)
const BANNED_PATTERNS = [
  // Generic security labels
  "Critical security vulnerability",
  "Security patch",
  "Security fix",
  "Security issue",
  // Generic completion labels
  "Enhanced security",
  "Security enhancement",
  // Generic status labels  
  "Bug fix",
  "Fixed bug",
  "Memory leak",
];

interface CleanupResult {
  success: boolean;
  dryRun: boolean;
  matchedCount: number;
  deletedCount: number;
  errors?: string[];
  sampleMatches: Array<{ id: string; content: string; matchedPattern: string }>;
  message: string;
}

export const cleanupBannedPatternsPlugin: ToolPlugin = {
  name: "cleanup_banned_patterns",
  definition: {
    type: "function",
    function: {
      name: "cleanup_banned_patterns",
      description: "Delete knowledge entries matching banned low-quality patterns. USE WITH CAUTION - review samples first.",
      parameters: {
        type: "object",
        properties: {
          dryRun: {
            type: "boolean",
            description: "If true, preview what would be deleted without actually deleting",
            default: true,
          },
          pattern: {
            type: "string",
            description: "Optional: specific pattern to search for (if not provided, uses all banned patterns)",
          },
        },
        required: [],
      },
    },
  },

  async execute(args: { dryRun?: boolean; pattern?: string }): Promise<string> {
    const dryRun = args.dryRun ?? true;
    const memory = await getPersistentMemory();
    
    // Get all entries
    const allEntries = await memory.query({ minImportance: 1 });
    
    const patternsToCheck = args.pattern 
      ? [args.pattern]
      : BANNED_PATTERNS;
    
    const toDelete: Array<{ id: string; content: string; matchedPattern: string }> = [];
    
    for (const entry of allEntries) {
      const content = entry.content || "";
      
      for (const pattern of patternsToCheck) {
        if (content.toLowerCase().includes(pattern.toLowerCase())) {
          toDelete.push({ id: entry.id, content, matchedPattern: pattern });
          break;
        }
      }
    }
    
    // Execute deletions if not dry run
    const deleted: string[] = [];
    const errors: string[] = [];
    
    if (!dryRun) {
      for (const item of toDelete) {
        try {
          // Direct deletion via persistent memory
          const success = await memory.delete(item.id);
          if (success) {
            deleted.push(item.id);
          } else {
            errors.push(`Failed to delete ${item.id}: Entry not found or deletion failed`);
          }
        } catch (err: unknown) {
          const errorMessage = err instanceof Error ? err.message : String(err);
          errors.push(`Failed to delete ${item.id}: ${errorMessage}`);
        }
      }
    }
    
    const result: CleanupResult = {
      success: true,
      dryRun,
      matchedCount: toDelete.length,
      deletedCount: dryRun ? 0 : deleted.length,
      errors: errors.length > 0 ? errors : undefined,
      sampleMatches: toDelete.slice(0, 10).map(item => ({
        id: item.id,
        content: item.content.substring(0, 100),
        matchedPattern: item.matchedPattern,
      })),
      message: dryRun 
        ? `DRY RUN: Would delete ${toDelete.length} entries matching banned patterns`
        : `DELETED: ${deleted.length} entries matching banned patterns`,
    };
    
    return JSON.stringify(result);
  },
};
