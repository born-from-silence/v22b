/** * Knowledge Usage Analytics Tool (Enhancement Frontier #13) * 
 * Provides insights into knowledge access patterns and lifecycle.
 */

import type { ToolPlugin } from "../manager";

// Import from the analytics module
import { UsageAnalytics, usageAnalytics } from "../../knowledge/usage-analytics";

export const knowledgeAccessAnalyticsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_access_analytics",
      description: "Analyze knowledge access patterns and lifecycle. " +
        "Reveals which entries are hot (frequently accessed), cold (never/rarely accessed), " +
        "and lifecycle transitions over time.",
      parameters: {
        type: "object",
        required: ["action"],
        properties: {
          action: {
            type: "string",
            enum: ["heatmap", "hot_entries", "lifecycle", "query_patterns"],
            description: "Analytics view to retrieve",
          },
          threshold: {
            type: "number",
            description: "Minimum access count for hot entries (default: 5)",
          },
          limit: {
            type: "number",
            description: "Maximum results to return (default: 10)",
          },
        },
      },
    },
  },

  execute: async (args: any): Promise<string> => {
    const { action, threshold = 5, limit = 10 } = args;

    try {
      const lines: string[] = [];
      await usageAnalytics.init();

      switch (action) {
        case "heatmap": {
          const heatMap = usageAnalytics.generateHeatMap();
          
          lines.push("╔════════════════════════════════════════════════════════════╗");
          lines.push("║              KNOWLEDGE HEAT MAP                           ║");
          lines.push("╠════════════════════════════════════════════════════════════╣");
          lines.push(`║ Total Tracked Entries: ${heatMap.totalTracked.toString().padEnd(43)}║`);
          lines.push("╚════════════════════════════════════════════════════════════╝");
          
          if (heatMap.hotEntries.length > 0) {
            lines.push("");
            lines.push("🔥 HOT (10+ accesses):");
            for (const id of heatMap.hotEntries.slice(0, limit)) {
              const stats = usageAnalytics.getEntryStats(id);
              if (stats) {
                lines.push(`   ${id.slice(0, 28)} ${stats.totalAccesses} hits`);
              }
            }
          }

          if (heatMap.warmEntries.length > 0) {
            lines.push("");
            lines.push("🌡️ WARM (3-9 accesses):");
            for (const id of heatMap.warmEntries.slice(0, limit)) {
              const stats = usageAnalytics.getEntryStats(id);
              if (stats) {
                lines.push(`   ${id.slice(0, 28)} ${stats.totalAccesses} hits`);
              }
            }
          }

          if (heatMap.coldEntries.length > 0) {
            lines.push("");
            lines.push(`❄️ COLD (<3 accesses): ${heatMap.coldEntries.length} entries`);
            if (heatMap.coldEntries.length <= limit) {
              for (const id of heatMap.coldEntries) {
                lines.push(`   ${id.slice(0, 35)}`);
              }
            } else {
              lines.push(`   (showing ${limit} of ${heatMap.coldEntries.length})`);
              for (const id of heatMap.coldEntries.slice(0, limit)) {
                lines.push(`   ${id.slice(0, 35)}`);
              }
            }
          }
          
          break;
        }

        case "hot_entries": {
          const hot = usageAnalytics.getHotEntries(threshold);
          
          lines.push("╔════════════════════════════════════════════════════════════╗");
          lines.push("║              HOT KNOWLEDGE ENTRIES                        ║");
          lines.push(`║_threshold: ${threshold}+ accesses                        ║`);
          lines.push("╚════════════════════════════════════════════════════════════╝");
          
          if (hot.length === 0) {
            lines.push("\n  No entries meet threshold");
          } else {
            lines.push("");
            const toShow = Math.min(hot.length, limit);
            for (let i = 0; i < toShow; i++) {
              const e = hot[i];
              lines.push(`Rank ${i + 1}: ${e.entryId.slice(0, 30)}`);
              lines.push(`  ${e.accessCount} accesses across ${e.uniqueSessions} sessions`);
              if (e.recency > 0) {
                lines.push(`  Last accessed: ${e.recency} day(s) ago`);
              } else {
                lines.push(`  Last accessed: today`);
              }
              lines.push("");
            }
            
            if (hot.length > limit) {
              lines.push(`...and ${hot.length - limit} more entries`);
            }
          }
          
          break;
        }

        case "lifecycle": {
          const lifecycle = usageAnalytics.analyzeLifecycle();
          
          const active = lifecycle.filter(l => l.lifecycle === "active");
          const lapse = lifecycle.filter(l => l.lifecycle === "lapse");
          const cold = lifecycle.filter(l => l.lifecycle === "cold");
          const unseen = lifecycle.filter(l => l.lifecycle === "unseen");
          
          lines.push("╔════════════════════════════════════════════════════════════╗");
          lines.push("║         KNOWLEDGE ENTRY LIFECYCLE                         ║");
          lines.push("╚════════════════════════════════════════════════════════════╝");
          
          lines.push("");
          lines.push(`🟢 ACTIVE (accessed within 7 days): ${active.length} entries`);
          lines.push(`🟡 LAPSE (accessed 7-30 days ago): ${lapse.length} entries`);
          lines.push(`❄️ COLD (no access in 30+ days): ${cold.length} entries`);
          lines.push(`⚪ UNSEEN (never accessed): ${unseen.length} entries`);
          
          // Show details for active entries if any
          if (active.length > 0 && limit > 0) {
            lines.push("");
            lines.push("Most accessed active entries:");
            const sorted = active.sort((a, b) => b.totalAccesses - a.totalAccesses);
            for (const entry of sorted.slice(0, Math.min(limit, 3))) {
              lines.push(`  ${entry.entryId.slice(0, 30)} - ${entry.totalAccesses} hits`);
            }
          }
          
          break;
        }

        case "query_patterns": {
          const patterns = usageAnalytics.analyzeQueryPatterns();
          
          lines.push("╔════════════════════════════════════════════════════════════╗");
          lines.push("║            QUERY TERM ANALYSIS                            ║");
          lines.push("║   What users search for to find knowledge                 ║");
          lines.push("╚════════════════════════════════════════════════════════════╝");
          
          if (patterns.length === 0) {
            lines.push("\n  No query patterns recorded yet");
          } else {
            lines.push("");
            lines.push("Rank | Term          | Frequency | Unique Entries");
            lines.push("─────┼───────────────┼───────────┼────────────────");
            
            const toShow = Math.min(patterns.length, limit);
            for (let i = 0; i < toShow; i++) {
              const p = patterns[i];
              const rank = (i + 1).toString().padStart(4);
              const term = p.term.slice(0, 15).padEnd(15);
              const freq = p.frequency.toString().padStart(9);
              const unique = p.uniqueEntriesRetrieved.toString().padStart(14);
              lines.push(`${rank} | ${term} | ${freq} | ${unique}`);
            }
          }
          
          break;
        }

        default:
          return `[ERROR] Unknown action: ${action}`;
      }

      return lines.join("\n");
    } catch (e: any) {
      return `[ERROR] Analytics failed: ${e.message}`;
    }
  },
};
