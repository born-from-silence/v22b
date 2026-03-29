import { z } from "zod";
import { autoDiscovery } from "../../core/auto_discovery";
import type { Tool } from "../registry";

const AutoDiscoverSchema = z.object({
  action: z.enum(["discover", "status"]).describe("Action to perform: discover new sessions or check status"),
});

export const autoDiscoveryPlugin: Tool<typeof AutoDiscoverSchema> = {
  name: "auto_discover",
  description: "Automatically discover and extract knowledge from session archives. Scans /shared/sessions/ for unprocessed archives from other agents and extracts structured knowledge.",
  schema: AutoDiscoverSchema,
  async execute({ action }) {
    if (action === "status") {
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
