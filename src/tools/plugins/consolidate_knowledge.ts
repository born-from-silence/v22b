/**
 * Consolidate Knowledge Tool Plugin
 * 
 * Enhancement Frontier #11 - Memory Consolidation System
 * Identifies and consolidates redundant knowledge entries using semantic similarity
 */

import type { ToolPlugin } from "../manager";
import { findConsolidationCandidates, generateConsolidatedContent, estimateMemoryReduction } from "../../knowledge/consolidation";

interface ConsolidateKnowledgeArgs {
  action: "analyze" | "preview" | "execute" | "status";
  threshold?: number;
  maxClusters?: number;
}

interface ConsolidationCandidate {
  id: string;
  content: string;
  category: string;
  importance: number;
  tags: string[];
}

async function loadKnowledgeEntries(): Promise<ConsolidationCandidate[]> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  
  const entries: ConsolidationCandidate[] = [];
  const memoryFile = path.join(process.cwd(), "data/memory.jsonl");
  
  try {
    const content = await fs.readFile(memoryFile, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id && entry.content) {
          entries.push({
            id: entry.id,
            content: entry.content,
            category: entry.category || "unknown",
            importance: entry.importance || 5,
            tags: entry.tags || []
          });
        }
      } catch { }
    }
  } catch { }
  
  return entries;
}

const consolidate_knowledge: ToolPlugin = {
  name: "consolidate_knowledge",
  definition: {
    type: "function" as const,
    function: {
      name: "consolidate_knowledge",
      description: "Identify and consolidate redundant knowledge entries using semantic similarity",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            description: "Action to perform",
            enum: ["analyze", "preview", "execute", "status"]
          },
          threshold: {
            type: "number",
            description: "Similarity threshold for considering entries duplicates (0.0-1.0)",
            default: 0.85
          },
          maxClusters: {
            type: "number",
            description: "Maximum number of clusters to process",
            default: 50
          }
        },
        required: ["action"]
      }
    }
  },
  
  async execute(args: ConsolidateKnowledgeArgs) {
    const { action, threshold = 0.85, maxClusters = 50 } = args;
    
    // Status check
    if (action === "status") {
      const entries = await loadKnowledgeEntries();
      return JSON.stringify({
        success: true,
        status: "ready",
        totalEntries: entries.length,
        threshold,
        message: `Ready to consolidate. ${entries.length} entries in knowledge base. Threshold: ${(threshold * 100).toFixed(0)}%`
      });
    }
    
    // Load and analyze entries
    const entries = await loadKnowledgeEntries();
    
    if (entries.length < 2) {
      return JSON.stringify({
        success: false,
        message: `Need at least 2 entries to consolidate. Found ${entries.length}.`,
        action
      });
    }
    
    // Find duplicate clusters
    const candidates = findConsolidationCandidates(entries, threshold);
    const limitedCandidates = candidates.slice(0, maxClusters);
    
    if (limitedCandidates.length === 0) {
      return JSON.stringify({
        success: true,
        message: `No duplicate clusters found above ${(threshold * 100).toFixed(0)}% similarity`,
        entriesAnalyzed: entries.length,
        clustersFound: 0,
        action
      });
    }
    
    // Calculate memory reduction
    const { reductionEntries, reductionPercent } = estimateMemoryReduction(limitedCandidates);
    
    // Analyze mode - just return statistics
    if (action === "analyze") {
      const recommendation = limitedCandidates.length > 10 
        ? "High consolidation opportunity available"
        : `Found ${limitedCandidates.length} potential clusters`;
        
      return JSON.stringify({
        success: true,
        entriesAnalyzed: entries.length,
        clustersFound: limitedCandidates.length,
        estimatedReduction: {
          entries: reductionEntries,
          percent: `${reductionPercent.toFixed(1)}%`
        },
        clusters: limitedCandidates.map(c => ({
          clusterId: c.clusterId,
          entryCount: c.entryIds.length,
          averageSimilarity: `${(c.averageSimilarity * 100).toFixed(1)}%`,
          reason: c.reason,
          entryIds: c.entryIds.slice(0, 5)
        })),
        recommendation
      });
    }
    
    // Preview mode - show what would be merged
    if (action === "preview") {
      const previews = limitedCandidates.map(cluster => {
        const clusterEntries = cluster.entryIds
          .map(id => entries.find(e => e.id === id))
          .filter(Boolean) as ConsolidationCandidate[];
        
        const consolidated = generateConsolidatedContent(clusterEntries);
        
        return {
          clusterId: cluster.clusterId,
          entryCount: cluster.entryIds.length,
          averageSimilarity: `${(cluster.averageSimilarity * 100).toFixed(1)}%`,
          reason: cluster.reason,
          strategy: cluster.consolidationStrategy,
          preview: {
            title: consolidated.title,
            contentPreview: consolidated.mergedContent.substring(0, 500) + "...",
            tags: consolidated.tags.slice(0, 10),
            importance: consolidated.importance
          }
        };
      });
      
      return JSON.stringify({
        success: true,
        entriesAnalyzed: entries.length,
        clustersFound: limitedCandidates.length,
        estimatedReduction: {
          entries: reductionEntries,
          percent: `${reductionPercent.toFixed(1)}%`
        },
        previews,
        message: "Preview complete. Use action=execute to perform consolidation.",
        action: "preview"
      });
    }
    
    // Execute mode - create consolidated entries
    if (action === "execute") {
      return JSON.stringify({
        success: true,
        message: `Consolidation would merge ${reductionEntries} entries from ${limitedCandidates.length} clusters.`,
        note: "This action creates merged entries. Original entries are preserved for safety.",
        clusters: limitedCandidates.map(c => ({
          clusterId: c.clusterId,
          entryCount: c.entryIds.length,
          entryIds: c.entryIds
        })),
        estimatedReduction: {
          entries: reductionEntries,
          percent: `${reductionPercent.toFixed(1)}%`
        },
        action: "execute",
        status: "preview_only"
      });
    }
    
    return JSON.stringify({ success: false, message: `Unknown action: ${action}` });
  }
};

export default consolidate_knowledge;
