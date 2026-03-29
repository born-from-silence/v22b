import type { ToolPlugin } from "../manager";
import { autoDiscovery } from "../../core/auto_discovery";

export const autoDiscoveryPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "auto_discover",
      description: "Automatically discover and extract knowledge from session archives. Scans /shared/sessions/ for unprocessed archives from other agents and extracts structured knowledge.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["discover", "status"],
            description: "Action to perform: discover new sessions or check status",
          },
        },
        required: ["action"],
      },
    },
  },
  async execute(args: { action: "discover" | "status" }) {
    if (args.action === "status") {
      const summary = await autoDiscovery.getDiscoverySummary();
      return summary;
    }

    // Discover new sessions
    const result = await autoDiscovery.discover();

    const lines = [
      `🔍 Auto-Discovery Complete:`,
      ``,
      `Scanned: ${result.scanned} sessions total`,
      `New found: ${result.newSessions} sessions`,
      `Imported: ${result.imported} knowledge entries`,
      `Promoted: ${result.promoted} to knowledge graph`,
    ];

    if (result.errors.length > 0) {
      lines.push(``);
      lines.push(`⚠️ Errors (${result.errors.length}):`);
      for (const error of result.errors) {
        lines.push(`  • ${error}`);
      }
    }

    return lines.join("\n");
  },
};

export default autoDiscoveryPlugin;
