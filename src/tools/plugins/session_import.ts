import type { ToolPlugin } from "../manager";
import { sessionArchiveIntegration } from "../../core/session-archive-integration";
import { getPersistentMemory } from "../../core/persistent_memory";

export const sessionImportPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "session_import",
      description: "Import knowledge from an archived session (created by PersistenceBridge). Extracts key decisions, findings, errors, and progress from past sessions and stores them in persistent memory for future retrieval. If no session_id is provided, imports from the most recent session from another agent.",
      parameters: {
        type: "object",
        properties: {
          session_id: {
            type: "string",
            description: "Optional: Specific session ID to import from. If not provided, imports the most recent session from another agent.",
          },
        },
      },
    },
  },
  execute: async (args: { session_id?: string }): Promise<string> => {
    try {
      const result = await sessionArchiveIntegration.importSession(args.session_id);
      if (result.imported === 0) {
        if (result.errors.length > 0) {
          return `Import failed: ${result.errors.join(", ")}`;
        }
        return "No new knowledge extracted from session.";
      }
      const persistentMemory = getPersistentMemory();
      await persistentMemory.initialize();
      const stats = await persistentMemory.query({ category: "imported", limit: 1 });
      return `Successfully imported ${result.imported} knowledge items from session.\n${result.errors.length > 0 ? "Notes:\n" + result.errors.join("\n") : ""}`;
    } catch (e: any) {
      return `Import failed with error: ${e.message}`;
    }
  },
};

export const sessionListPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "session_list",
      description: "List archived sessions available from other agents. Shows sessions that can be imported for knowledge extraction.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  execute: async (): Promise<string> => {
    try {
      const summary = await sessionArchiveIntegration.getColdStartSummary();
      return summary;
    } catch (e: any) {
      return `Failed to list sessions: ${e.message}`;
    }
  },
};
