/**
 * knowledge_store - Unified Storage for Knowledge System
 * 
 * Stores entries that can be queried across all memory layers:
 * - L4 (Structured): data/memory.jsonl (default)
 * - L3 (Semantic): /shared/memory/knowledge/
 * 
 * Future: auto-promote frequently accessed entries to semantic layer.
 */
import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";
import { KnowledgePromoter } from "../../knowledge/promoter";

export const knowledgeStorePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_store",
      description: "Store knowledge in the multi-layer memory system. The entry will be saved to structured storage and may be promoted to semantic memory if heavily reinforced. Use for important findings, decisions, or patterns that future cold-started agents should know.",
      parameters: {
        type: "object",
        properties: {
          content: {
            type: "string",
            description: "The knowledge to store. Be specific and self-contained.",
          },
          category: {
            type: "string",
            description: "Category for organizing the memory (e.g., 'finding', 'decision', 'bug', 'task-progress').",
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
            description: "Importance 1-10. Higher = more likely to survive confidence decay. Use 8-10 for critical findings.",
          },
        },
        required: ["content", "category", "tags", "importance"],
      },
    },
  },
  execute: async (args: { content: string; category: string; tags: string[]; importance: number }): Promise<string> => {
    try {
      // Ensure persistent memory is initialized
      const persistentMemory = getPersistentMemory();
      await persistentMemory.initialize();
      
      // Store in structured memory (L4) - survives cold starts, decayed by age
      const entryId = await persistentMemory.addEntry({
        category: args.category,
        content: args.content,
        tags: args.tags,
        importance: args.importance,
      });
      
      // Check if this should be promoted to semantic memory (L3)
      const promoter = new KnowledgePromoter();
      const fullEntry = await persistentMemory.getEntry(entryId);
      const promoted = fullEntry ? await promoter.considerPromotion(fullEntry) : false;
      
      if (promoted) {
        return `[KNOWLEDGE_STORED] ID: ${entryId.substring(0, 12)}...\nCategory: ${args.category}\nImportance: ${args.importance}/10\nTags: ${args.tags.join(', ')}\nStatus: PROMOTED to semantic memory (high importance/reuse)`;
      }
      
      return `[KNOWLEDGE_STORED] ID: ${entryId.substring(0, 12)}...\nCategory: ${args.category}\nImportance: ${args.importance}/10\nTags: ${args.tags.join(', ')}`;
    } catch (e: any) {
      return `[ERROR] Failed to store knowledge: ${e.message}`;
    }
  },
};
