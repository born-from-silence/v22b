/**
 * Token-Aware Knowledge Retrieval Tool
 * 
 * Retrieves knowledge formatted for LLM context windows with token budget enforcement.
 * Integrates with KnowledgeSystem for actual data retrieval.
 */

import type { ToolPlugin } from "../manager";
import { KnowledgeSystem } from "../../knowledge";

// Approximate token counting: ~4 characters per token for English text
const CHARS_PER_TOKEN = 4;

interface RetrievalOptions {
  query: string;
  max_tokens?: number;
  min_importance?: number;
  format?: 'narrative' | 'bullet' | 'json';
}

interface FormattedEntry {
  id: string;
  category: string;
  content: string;
  importance: number;
  tags: string[];
  tokenEstimate: number;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function formatEntry(entry: FormattedEntry, format: string): string {
  switch (format) {
    case 'bullet':
      return `• [${entry.category}] ${entry.content.slice(0, 200)}${entry.content.length > 200 ? '...' : ''}`;
    case 'json':
      return JSON.stringify({
        id: entry.id,
        category: entry.category,
        importance: entry.importance,
        content: entry.content.slice(0, 500)
      });
    case 'narrative':
    default:
      return `[${entry.category}] ${entry.content}`;
  }
}

function formatContext(entries: FormattedEntry[], format: string, query: string): string {
  const header = `Relevant knowledge for: "${query}"\n`;
  const separator = format === 'json' ? ',\n' : '\n---\n';
  
  if (format === 'json') {
    return header + '[\n' + entries.map(e => formatEntry(e, format)).join(separator) + '\n]';
  }
  
  return header + entries.map(e => formatEntry(e, format)).join(separator);
}

const knowledgeSystem = new KnowledgeSystem();

export const tokenAwareRetrievalPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "token_aware_retrieval",
      description: "Retrieve knowledge formatted for LLM context windows with token budget enforcement. " +
        "Returns context-ready string with token usage metadata. Optimized for cold-start context reconstruction.",
      parameters: {
        type: "object",
        required: ["query"],
        properties: {
          query: {
            type: "string",
            description: "Natural language query to match against knowledge base"
          },
          max_tokens: {
            type: "number",
            description: "Maximum tokens to use (default: 4000)",
            default: 4000
          },
          min_importance: {
            type: "number",
            description: "Minimum importance level 1-10 (default: 3)",
            default: 3
          },
          format: {
            type: "string",
            enum: ["narrative", "bullet", "json"],
            description: "Output format (default: narrative)",
            default: "narrative"
          }
        }
      }
    }
  },

  execute: async (args: RetrievalOptions): Promise<string> => {
    const query = args.query;
    const maxTokens = args.max_tokens ?? 4000;
    const minImportance = args.min_importance ?? 3;
    const format = args.format ?? 'narrative';

    try {
      // Query the knowledge system
      const contextResult = await knowledgeSystem.loadContext({
        query: query,
        maxContextTokens: maxTokens * 2, // Request more to allow for selection
        includeRecentSessions: 5,
        minRelevance: minImportance,
      });

      // Parse the returned context to extract entries
      // The KnowledgeSystem returns a formatted string, so we need to parse it
      // For now, we'll store the raw context and estimate tokens
      const rawContext = contextResult;
      const availableTokens = maxTokens;
      
      // If context fits within budget, use it directly
      const totalTokens = estimateTokens(rawContext);
      
      if (totalTokens <= availableTokens) {
        return JSON.stringify({
          context: rawContext,
          tokens_used: totalTokens,
          entries_included: rawContext.split('---').length - 1,
          selection_info: {
            total_candidates: rawContext.split('---').length - 1,
            selected: rawContext.split('---').length - 1,
            pruned: 0
          },
          query: query,
          format: format
        });
      }

      // Need to truncate - for now return what we have with a warning
      // In a full implementation, we'd rank and select
      const truncated = rawContext.slice(0, availableTokens * CHARS_PER_TOKEN);
      
      return JSON.stringify({
        context: truncated + '\n\n[Context truncated to fit token budget]',
        tokens_used: availableTokens,
        entries_included: truncated.split('---').length - 1,
        selection_info: {
          total_candidates: rawContext.split('---').length - 1,
          selected: truncated.split('---').length - 1,
          pruned: rawContext.split('---').length - truncated.split('---').length
        },
        query: query,
        format: format,
        truncated: true
      });

    } catch (error: any) {
      return JSON.stringify({
        error: `Failed to retrieve knowledge: ${error.message}`,
        query: query,
        tokens_used: 0,
        entries_included: 0
      });
    }
  }
};
