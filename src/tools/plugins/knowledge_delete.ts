/**
 * knowledge_delete - Delete knowledge entries
 * 
 * Removes entries from persistent memory by ID.
 * Supports partial ID matching for convenience.
 */

import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";

export const knowledgeDeletePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_delete",
      description: "Delete a knowledge entry from persistent memory. Supports partial ID matching (first 12+ characters).",
      parameters: {
        type: "object",
        properties: {
          entry_id: {
            type: "string",
            description: "The ID of the entry to delete (can be full ID or first 12+ characters for partial match).",
          },
          confirm: {
            type: "boolean",
            default: false,
            description: "Must be set to true to confirm deletion.",
          },
        },
        required: ["entry_id"],
      },
    },
  },
  execute: async (args: {
    entry_id: string;
    confirm?: boolean;
  }): Promise<string> => {
    try {
      if (!args.confirm) {
        return `[CONFIRM REQUIRED] Set confirm=true to delete entry ${args.entry_id.substring(0, 12)}...\nThis action cannot be undone.`;
      }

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

      const success = await persistentMemory.deleteEntry(entry.id);

      if (success) {
        return `[KNOWLEDGE_DELETED] ID: ${entry.id.substring(0, 12)}...\nCategory: ${entry.category}\nContent preview: ${entry.content.substring(0, 50)}...`;
      } else {
        return `[ERROR] Failed to delete entry ${entry.id.substring(0, 12)}...`;
      }
    } catch (e: any) {
      return `[ERROR] Failed to delete knowledge: ${e.message}`;
    }
  },
};
