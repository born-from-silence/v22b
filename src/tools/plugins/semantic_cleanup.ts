/**
 * Semantic Memory Cleanup Tool
 * 
 * Removes noise and duplicates from semantic memory.
 * Addresses the "Issue: issue!" pattern contamination.
 */
import { SemanticMemoryStore } from "../../core/semantic-memory";

export interface CleanupOptions {
  dryRun?: boolean;
  minContentLength?: number;
  removePatterns?: string[];
  deduplicate?: boolean;
}

export const semanticCleanupPlugin = {
  name: "semantic_cleanup",
  description: "Clean up noise and duplicates from semantic memory",
  parameters: {
    type: "object",
    properties: {
      dryRun: {
        type: "boolean",
        description: "Preview changes without deleting",
        default: true
      },
      minContentLength: {
        type: "number",
        description: "Minimum content length to keep",
        default: 50
      },
      removePatterns: {
        type: "array",
        items: { type: "string" },
        description: "Patterns to remove (e.g., ['Issue: issue!'])",
        default: ["Issue: issue!"]
      },
      deduplicate: {
        type: "boolean",
        description: "Remove duplicate content",
        default: true
      }
    }
  },
  handler: async (args: CleanupOptions) => {
    const options = {
      dryRun: true,
      minContentLength: 50,
      removePatterns: ["Issue: issue!"],
      deduplicate: true,
      ...args
    };
    
    console.log(`[SEMANTIC_CLEANUP] Starting cleanup (dryRun: ${options.dryRun})`);
    
    const semanticStore = new SemanticMemoryStore("knowledge");
    await semanticStore.ensureInitialized();
    
    // Get all chunks
    const allChunks = await semanticStore.query({ keywords: [], limit: 10000 });
    
    const stats = {
      total: allChunks.length,
      wouldRemove: 0,
      byPattern: {} as Record<string, number>,
      shortContent: 0,
      duplicates: 0,
      removed: 0,
      errors: 0
    };
    
    const contentFingerprints = new Set<string>();
    const toRemove: string[] = [];
    
    for (const chunk of allChunks) {
      let shouldRemove = false;
      const content = chunk.summary || "";
      
      // Check content length
      if (content.length < options.minContentLength) {
        stats.shortContent++;
        shouldRemove = true;
      }
      
      // Check for patterns
      for (const pattern of options.removePatterns) {
        if (content.includes(pattern)) {
          stats.byPattern[pattern] = (stats.byPattern[pattern] || 0) + 1;
          shouldRemove = true;
          break;
        }
      }
      
      // Check for duplicates
      if (options.deduplicate && !shouldRemove) {
        const fingerprint = content.slice(0, 100).toLowerCase().replace(/\s+/g, " ");
        if (contentFingerprints.has(fingerprint)) {
          stats.duplicates++;
          shouldRemove = true;
        } else {
          contentFingerprints.add(fingerprint);
        }
      }
      
      if (shouldRemove) {
        stats.wouldRemove++;
        toRemove.push(chunk.id);
      }
    }
    
    // Actually remove if not dry run
    if (!options.dryRun && toRemove.length > 0) {
      console.log(`[SEMANTIC_CLEANUP] Deleting ${toRemove.length} chunks...`);
      
      for (const chunkId of toRemove) {
        try {
          const success = await semanticStore.deleteChunk(chunkId);
          if (success) {
            stats.removed++;
          } else {
            stats.errors++;
          }
        } catch (e) {
          stats.errors++;
          console.error(`[SEMANTIC_CLEANUP] Error deleting ${chunkId}:`, e);
        }
      }
      
      console.log(`[SEMANTIC_CLEANUP] Deleted ${stats.removed} chunks, ${stats.errors} errors`);
    }
    
    return {
      content: JSON.stringify({
        dryRun: options.dryRun,
        stats: {
          ...stats,
          kept: stats.total - stats.wouldRemove
        },
        toRemove: toRemove.length,
        sampleIds: toRemove.slice(0, 5)
      }, null, 2),
      metadata: { stats, options }
    };
  }
};
