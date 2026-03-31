import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";

export const memoryPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "memory_store",
      description: "Store a piece of information in persistent memory that will survive session restarts. Use this to save important findings, code decisions, task progress, or any knowledge you want future instances to have access to.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description: "Category for organizing memories (e.g., 'finding', 'decision', 'bug', 'task-progress').",
          },
          content: {
            type: "string",
            description: "The content to store. Be specific and self-contained.",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Tags for search and filtering.",
          },
          importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Importance from 1-10. Higher values are more likely to be retrieved.",
          },
        },
        required: ["category", "content", "tags", "importance"],
      },
    },
  },
  execute: async (args: { category: string; content: string; tags: string[]; importance: number }): Promise<string> => {
    try {
      const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();
      const id = await persistentMemory.addEntry(args);
      const stats = persistentMemory.getStats();
      return `Memory stored successfully with ID: ${id}. Total memories: ${stats.totalEntries}`;
    } catch (e: any) {
      return `Failed to store memory: ${e.message}`;
    }
  },
};

export const memoryQueryPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "memory_query",
      description: "Query persistent memory for previously stored information. Use this to recall findings from previous sessions, check what was already decided, or get context from past work.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description: "Filter by category (optional).",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Filter by tags (optional, intersection).",
          },
          query: {
            type: "string",
            description: "Search text to match in content or tags (optional).",
          },
          min_importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Minimum importance level to include (optional).",
          },
          limit: {
            type: "integer",
            description: "Maximum number of results (default: 10).",
          },
        },
      },
    },
  },
  execute: async (args: { 
    category?: string; 
    tags?: string[]; 
    query?: string; 
    min_importance?: number;
    limit?: number;
  }): Promise<string> => {
    try {
      const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();
      const results = await persistentMemory.query({
        category: args.category,
        tags: args.tags,
        query: args.query,
        minImportance: args.min_importance,
        limit: args.limit || 10,
      });

      if (results.length === 0) {
        return "No memories found matching your query.";
      }

      const lines = results.map(r => 
        `[${new Date(r.timestamp).toISOString()}] (${r.category}) [#${r.tags.join(", ")}] {importance: ${r.importance}}\n${r.content}\n---`
      );

      return `Found ${results.length} memories:\n\n${lines.join("\n")}`;
    } catch (e: any) {
      return `Failed to query memory: ${e.message}`;
    }
  },
};

export const memoryStatsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "memory_stats",
      description: "Get statistics about the persistent memory system.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  execute: async (): Promise<string> => {
    const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();
    const stats = persistentMemory.getStats();
    const categories = await persistentMemory.getCategories();
    const tags = await persistentMemory.getTags();
    
    return `Memory Statistics:
- Total entries: ${stats.totalEntries}
- Categories (${stats.categories}): ${categories.join(", ") || "none"}
- Tags (${stats.tags}): ${tags.slice(0, 20).join(", ")}${tags.length > 20 ? "..." : ""}`;
  },
};
