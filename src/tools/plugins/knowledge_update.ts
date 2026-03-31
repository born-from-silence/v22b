/**
 * knowledge_update - Update existing knowledge entries
 * 
 * Allows modifying stored knowledge (content, category, tags, importance)
 * while preserving the original timestamp and ID.
 */

import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";

export const knowledgeUpdatePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_update",
      description: "Update an existing knowledge entry in persistent memory. Allows modifying content, category, tags, or importance while preserving the original ID and timestamp.",
      parameters: {
        type: "object",
        properties: {
          entry_id: {
            type: "string",
            description: "The ID of the entry to update (can be full ID or first 12+ characters).",
          },
          content: {
            type: "string",
            description: "New content for the entry (optional - leave empty to keep current).",
          },
          category: {
            type: "string",
            description: "New category (optional - leave empty to keep current).",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "New tags (optional - leave empty to keep current).",
          },
          importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "New importance level 1-10 (optional - leave empty to keep current).",
          },
        },
        required: ["entry_id"],
      },
    },
  },
  execute: async (args: {
    entry_id: string;
    content?: string;
    category?: string;
    tags?: string[];
    importance?: number;
  }): Promise<string> => {
    try {
      const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();

      // Find entry by ID (allow partial match)
      const allEntries = await persistentMemory.query({ limit: 10000 });
      let entry = allEntries.find(e => e.id === args.entry_id);
      
      if (!entry && args.entry_id.length >= 12) {
        // Try partial match
        entry = allEntries.find(e => e.id.startsWith(args.entry_id));
      }

      if (!entry) {
        return `[ERROR] Entry not found: ${args.entry_id}`;
      }

      // Build updates object (only include defined fields)
      const updates: any = {};
      if (args.content !== undefined && args.content !== "") updates.content = args.content;
      if (args.category !== undefined && args.category !== "") updates.category = args.category;
      if (args.tags !== undefined && args.tags.length > 0) updates.tags = args.tags;
      if (args.importance !== undefined) updates.importance = args.importance;

      if (Object.keys(updates).length === 0) {
        return `[WARNING] No updates provided for entry ${entry.id.substring(0, 12)}...`;
      }

      const success = await persistentMemory.updateEntry(entry.id, updates);

      if (success) {
        const updatedFields = Object.keys(updates).join(", ");
        return `[KNOWLEDGE_UPDATED] ID: ${entry.id.substring(0, 12)}...\nUpdated: ${updatedFields}`;
      } else {
        return `[ERROR] Failed to update entry ${entry.id.substring(0, 12)}...`;
      }
    } catch (e: any) {
      return `[ERROR] Failed to update knowledge: ${e.message}`;
    }
  },
};
