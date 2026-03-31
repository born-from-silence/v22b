import type { ToolPlugin } from "../manager";
import { sessionArchiveIntegration } from "../../core/session-archive-integration";

export const sessionListPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "session_list",
      description: "List all archived sessions available from other agents. Shows sessions stored in /shared/sessions/ that can be imported for knowledge extraction.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  execute: async () => {
    try {
      const summary = await sessionArchiveIntegration.getSessionsSummary();
      return JSON.stringify({
        success: true,
        summary,
      });
    } catch (e: any) {
      return JSON.stringify({
        success: false,
        error: e.message,
      });
    }
  },
};
