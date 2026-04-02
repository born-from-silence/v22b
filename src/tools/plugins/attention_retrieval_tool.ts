/**
 * Attention-Based Retrieval Tool Plugin - Enhancement Frontier #2
 * Session 205
 */

import type { ToolPlugin } from "../manager";
import { KnowledgeSystem } from "../../knowledge";
import { attentionBasedRetrieval } from "./attention_retrieval";

// Simple wrapper for querying memories using KnowledgeSystem
async function queryMemories(filters: { maxResults?: number; minRelevance?: number; query?: string }) {
  const ks = new KnowledgeSystem();
  
  // Query across all sources
  const result = await ks.loadContext({
    query: filters.query || "",
    maxContextTokens: filters.maxResults || 50,
    minRelevance: filters.minRelevance || 0,
    includeRecentSessions: 5,
  });
  
  // Parse results into entries
  return result ? result.split('---').filter(s => s.trim()).map((content, i) => ({
    id: `entry_${i}`,
    content: content.trim(),
    importance: 5,
    tags: [],
    category: 'finding',
  })) : [];
}

const plugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "attention_retrieval",
      description: "Attention-based knowledge retrieval with query-aware scoring, cross-memory attention, and graph structural attention (Enhancement Frontier #2)",
      parameters: {
        query: { type: "string", description: "Natural language query to search for" },
        max_tokens: { type: "number", description: "Maximum tokens to return", default: 4000 },
        min_importance: { type: "number", description: "Minimum importance level to include (1-10)", default: 3 },
        include_metrics: { type: "boolean", description: "Include attention metrics in output", default: true },
      },
    },
  },

  async execute(args: any): Promise<string> {
    try {
      const result = await attentionBasedRetrieval(
        args.query || "",
        args.max_tokens || 4000,
        args.min_importance || 3,
        { query: queryMemories }
      );

      return JSON.stringify({
        success: true,
        context: result.context,
        tokens_used: result.tokensUsed,
        entries_included: result.entriesIncluded,
        attention_metrics: args.include_metrics !== false ? {
          query_strength: result.metrics.queryAttentionStrength,
          diversity: result.metrics.crossAttentionDiversity,
          structural_coherence: result.metrics.structuralCoherence,
          combined_score: result.metrics.combinedScore,
        } : undefined,
        frontier: "#2",
        version: "v1.0",
        enhancements: [
          "Query-aware attention scoring",
          "Cross-memory self-attention", 
          "Graph topology structural attention",
          "Attention-weighted token budget allocation",
        ],
      }, null, 2);
    } catch (error: any) {
      return JSON.stringify({
        success: false,
        error: `Attention-based retrieval failed: ${error.message}`,
      });
    }
  },
};

export default plugin;
