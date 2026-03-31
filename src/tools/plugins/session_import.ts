import type { ToolPlugin } from "../manager";
import { sessionArchiveIntegration } from "../../core/session-archive-integration";

interface ImportInput {
  sessionId?: string;
}

export const sessionImportPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "session_import",
      description: "Import knowledge from an archived session (created by PersistenceBridge). Extracts key decisions, findings, errors, and progress from past sessions and stores them in persistent memory for future retrieval. If no session_id is provided, imports from the most recent session from another agent.",
      parameters: {
        type: "object",
        properties: {
          sessionId: {
            type: "string",
            description: "Optional session ID. If omitted, imports from the most recent session from another agent.",
          },
        },
      },
    },
  },
  execute: async (args: ImportInput) => {
    try {
      const result = await sessionArchiveIntegration.importSession(args.sessionId);
      return JSON.stringify(result, null, 2);
    } catch (e: any) {
      return JSON.stringify({
        imported: 0,
        promoted: 0,
        sessionId: args.sessionId || "",
        errors: [String(e)],
      }, null, 2);
    }
  },
};
