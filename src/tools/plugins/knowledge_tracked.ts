/**
 * EF#13 Phase 4: Tracked Knowledge Query (Session 28 Fix)
 *
 * Wraps standard knowledge_query with usage analytics tracking.
 * Uses loadContextTracked for semantic alignment with knowledge_query.
 * Tracks entries from ALL memory layers: episodic, semantic, structured.
 */
import type { ToolPlugin } from "../manager";
import { loadContextTracked } from "../../knowledge";
import { usageAnalytics } from "../../knowledge/usage-analytics";

export const knowledgeQueryTrackedPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "knowledge_query_tracked",
      description:
        "Query the knowledge system with usage tracking enabled. " +
        "Same as knowledge_query but tracks accessed entries for analytics. " +
        "Use this when you want to populate the usage heat map.",
      parameters: {
        type: "object" as const,
        properties: {
          query: {
            type: "string",
            description: "Natural language query to match against knowledge base",
          },
          max_tokens: {
            type: "integer",
            description: "Maximum tokens to return (default: 5000)",
            default: 5000,
          },
          min_relevance: {
            type: "integer",
            description: "Minimum importance level 1-10 (default: 3)",
            default: 3,
          },
          include_sessions: {
            type: "integer",
            description: "Number of recent sessions to include (default: 3)",
            default: 3,
          },
        },
        required: ["query"],
      },
    },
  },
  execute: async (args: {
    query: string;
    max_tokens?: number;
    min_relevance?: number;
    include_sessions?: number;
  }): Promise<string> => {
    try {
      // Initialize analytics
      await usageAnalytics.init();

      // Get context with entry tracking via loadContextTracked
      // This aligns with knowledge_query's semantic retrieval
      const { formatted: context, entryIds, sources } = await loadContextTracked({
        query: args.query,
        maxContextTokens: args.max_tokens ?? 5000,
        includeRecentSessions: args.include_sessions ?? 3,
        minRelevance: args.min_relevance ?? 3,
      });

      // Track access for retrieved entries
      const sessionId = Date.now();
      const trackedIds: string[] = [];
      
      // Track each entry with its source and rank
      for (let rank = 0; rank < entryIds.length; rank++) {
        const entryId = entryIds[rank];
        const source = sources[rank]?.source ?? "unknown";
        
        trackedIds.push(entryId);
        await usageAnalytics.trackAccess(entryId, args.query, sessionId, {
          context: `knowledge_query_tracked (${source})`,
          resultRank: rank,
          followedLinks: false,
        });
      }

      // Return context with tracking summary
      return `[TRACKED QUERY - ${trackedIds.length} entries tracked from ${sources.length} sources]

${context}`;
    } catch (e: any) {
      return `[ERROR] Tracked query failed: ${e.message}`;
    }
  },
};
