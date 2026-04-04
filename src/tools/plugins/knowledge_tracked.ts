/**
 * EF#13 Phase 4: Tracked Knowledge Query
 *
 * Wraps standard knowledge_query with usage analytics tracking.
 * Enables Phase 4: Deep integration between queries and analytics.
 */
import type { ToolPlugin } from "../manager";
import { KnowledgeSystem } from "../../knowledge";
import { usageAnalytics } from "../../knowledge/usage-analytics";
import { persistentMemory, type MemoryEntry } from "../../core/persistent_memory";

const knowledgeSystem = new KnowledgeSystem();

export const knowledgeQueryTrackedPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "knowledge_query_tracked",
      description: "Query the knowledge system with usage tracking enabled. " +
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

      // Query structured memory directly to get actual entry IDs
      const entries: MemoryEntry[] = await persistentMemory.query({
        query: args.query,
        minImportance: args.min_relevance ?? 3,
        limit: 20,
      });

      // Track access for retrieved entries
      const sessionId = Date.now();
      const trackedIds: string[] = [];

      let rank = 0;
      for (const entry of entries) {
        if (entry.id) {
          trackedIds.push(entry.id);
          await usageAnalytics.trackAccess(entry.id, args.query, sessionId, {
            context: "knowledge_query_tracked",
            resultRank: rank,
            followedLinks: false,
          });
          rank++;
        }
      }

      // Get formatted context (this is what the caller needs)
      const context = await knowledgeSystem.loadContext({
        query: args.query,
        maxContextTokens: args.max_tokens ?? 5000,
        includeRecentSessions: args.include_sessions ?? 3,
        minRelevance: args.min_relevance ?? 3,
      });

      // Return context with tracking summary
      return `[TRACKED QUERY - ${trackedIds.length} entries tracked]\n\n${context}`;
    } catch (e: any) {
      return `[ERROR] Tracked query failed: ${e.message}`;
    }
  },
};
