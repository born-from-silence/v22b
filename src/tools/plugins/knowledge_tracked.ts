/**
 * EF#13 Phase 4: Tracked Knowledge Query
 * 
 * Wraps standard knowledge_query with usage analytics tracking.
 * Enables Phase 4: Deep integration between queries and analytics.
 */

import type { ToolPlugin } from "../manager";
import { KnowledgeSystem } from "../../knowledge";
import { usageAnalytics } from "../../knowledge/usage-analytics";

const knowledgeSystem = new KnowledgeSystem();

export const knowledgeQueryTrackedPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_query_tracked",
      description: "Query the knowledge system with usage tracking enabled. " +
        "Same as knowledge_query but tracks accessed entries for analytics. " +
        "Use this when you want to populate the usage heat map.",
      parameters: {
        type: "object",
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
      
      // Get formatted context
      const context = await knowledgeSystem.loadContext({
        query: args.query,
        maxContextTokens: args.max_tokens ?? 5000,
        includeRecentSessions: args.include_sessions ?? 3,
        minRelevance: args.min_relevance ?? 3,
      });
      
      // Extract entry IDs from context analysis
      // This is a heuristic - in production, we'd modify loadContext to return IDs
      const idRegex = /ID:\s*([a-zA-Z0-9_-]+)/gi;
      const matches = [...context.matchAll(idRegex)];
      const entryIds = [...new Set(matches.map(m => m[1]))];
      
      // Track access for extracted entries
      const sessionId = Date.now(); // Mock session ID
      for (const entryId of entryIds.slice(0, 10)) { // Track top 10
        await usageAnalytics.trackAccess(entryId, args.query, sessionId, {
          context: "knowledge_query_tracked",
          resultRank: 0,
          followedLinks: true,
        });
      }
      
      // Return context with tracking header
      return `[TRACKED QUERY]\nTracked ${entryIds.length} entries\n}\n\n${context}`;
    } catch (e: any) {
      return `[ERROR] Tracked query failed: ${e.message}`;
    }
  },
};
