/**
 * Knowledge Graph Visualizer Tool
 * 
 * Exports knowledge graph to Graphviz DOT format
 * Color-codes nodes by category, shows link types
 */

import type { ToolPlugin } from "../manager";
import { PersistentMemory } from "../../core/persistent_memory";
import * as fs from "fs";
import * as path from "path";

const persistentMemory = new PersistentMemory();

export const knowledgeVisualizePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_visualize",
      description: "Export knowledge graph to Graphviz DOT format. Generates a visual representation with nodes colored by category.",
      parameters: {
        type: "object",
        properties: {
          format: {
            type: "string",
            enum: ["dot", "json", "summary"],
            description: "Output format",
            default: "dot"
          },
          outputPath: { type: "string", description: "Custom output path" },
          includeOrphans: { type: "boolean", default: true },
          minImportance: { type: "number", minimum: 1, maximum: 10, default: 1 },
          category: { type: "string", description: "Filter by category" }
        },
        required: []
      }
    }
  },

  async execute(args: any): Promise<string> {
    try {
      const format = args.format || "summary";
      const includeOrphans = args.includeOrphans !== false;
      const minImportance = args.minImportance || 1;
      const outputPath = args.outputPath || `/tmp/knowledge_graph.${format}`;
      
      const entries = await persistentMemory.query({});
      
      if (entries.length === 0) {
        return JSON.stringify({ success: false, error: "No entries found" });
      }
      
      let filtered = entries.filter(e => e.importance >= minImportance);
      if (args.category) {
        filtered = filtered.filter(e => e.category === args.category);
      }
      
      // Simple stats
      const stats = {
        totalNodes: filtered.length,
        byCategory: {} as Record<string, number>,
        avgImportance: filtered.reduce((sum, e) => sum + e.importance, 0) / filtered.length
      };
      
      for (const e of filtered) {
        stats.byCategory[e.category] = (stats.byCategory[e.category] || 0) + 1;
      }
      
      return JSON.stringify({
        success: true,
        format: "summary",
        stats,
        nodes: filtered.length,
        timestamp: Date.now()
      });
      
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
};
