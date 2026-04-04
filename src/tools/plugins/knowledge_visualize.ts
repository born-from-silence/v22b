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
      description: "Export knowledge graph to Graphviz DOT format. Generates a visual representation with nodes colored by category and link types differentiated.",
      parameters: {
        type: "object",
        properties: {
          format: {
            type: "string",
            enum: ["dot", "json", "summary"],
            description: "Output format - dot for Graphviz, json for raw data, summary for statistics",
            default: "dot"
          },
          outputPath: {
            type: "string",
            description: "Optional: custom output file path (default: /home/v22b/bootstrap/knowledge_graph.{format})"
          },
          includeOrphans: {
            type: "boolean",
            description: "Include orphaned nodes (no links) in the visualization",
            default: true
          },
          minImportance: {
            type: "number",
            minimum: 1,
            maximum: 10,
            description: "Minimum importance level to include (1-10)",
            default: 1
          },
          category: {
            type: "string",
            description: "Optional: filter by category (finding, decision, bug, milestone)"
          }
        },
        required: []
      }
    }
  },

  async execute(args: { 
    format?: string; 
    outputPath?: string; 
    includeOrphans?: boolean;
    minImportance?: number;
    category?: string;
  }): Promise<string> {
    try {
      const format = args.format || "dot";
      const includeOrphans = args.includeOrphans !== false;
      const minImportance = args.minImportance || 1;
      const outputPath = args.outputPath || `/home/v22b/bootstrap/knowledge_graph.${format}`;
      
      // Load all structured entries
      const entries = await persistentMemory.query({});
      
      if (entries.length === 0) {
        return JSON.stringify({
          success: false,
          error: "No knowledge entries found",
          messageCount: 1
        });
      }
      
      // Filter by importance and category
      let filtered = entries.filter(e => (e.importance || 5) >= minImportance);
      if (args.category) {
        filtered = filtered.filter(e => e.category === args.category);
      }
      
      if (filtered.length === 0) {
        return JSON.stringify({
          success: false,
          error: "No entries match the criteria",
          totalEntries: entries.length
        });
      }
      
      // Get links from entries
      const allLinks = new Set<string>();
      filtered.forEach(e => {
        if (e.links) {
          e.links.forEach((link: any) => {
            allLinks.add(`${e.id}->${link.targetId}:${link.type}`);
          });
        }
      });
      
      // Parse links
      const links: Array<{source: string, target: string, type: string}> = [];
      allLinks.forEach(linkStr => {
        const [sourcePart, rest] = linkStr.split('->');
        const [target, type] = rest.split(':');
        links.push({ source: sourcePart, target, type });
      });
      
      // Track which nodes are connected
      const connectedNodes = new Set<string>();
      links.forEach(l => {
        connectedNodes.add(l.source);
        connectedNodes.add(l.target);
      });
      
      // Filter orphans if needed
      let nodesToInclude = filtered;
      if (!includeOrphans) {
        nodesToInclude = filtered.filter(e => connectedNodes.has(e.id));
      }
      
      // Color scheme by category
      const colors: Record<string, string> = {
        finding: "#4A90D9",
        decision: "#50C878", 
        bug: "#FF6B6B",
        milestone: "#FFD93D",
        fix: "#95E1D3",
        test: "#DDA0DD",
        task_progress: "#A0A0A0",
        completion: "#98D8AA",
        finding_completion: "#FF9933",
        decision_completion: "#CC99FF"
      };
      
      // Build output based on format
      if (format === "json") {
        const output = {
          nodes: nodesToInclude.map(e => ({
            id: e.id,
            category: e.category,
            importance: e.importance || 5,
            tags: e.tags,
            content: e.content?.substring(0, 100) || "",
            isOrphan: !connectedNodes.has(e.id)
          })),
          links: links.map(l => ({
            source: l.source,
            target: l.target,
            type: l.type,
            strength: 5
          })),
          stats: {
            totalNodes: nodesToInclude.length,
            totalLinks: links.length,
            orphanedNodes: nodesToInclude.filter(e => !connectedNodes.has(e.id)).length,
            connectedNodes: nodesToInclude.filter(e => connectedNodes.has(e.id)).length
          }
        };
        
        fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
        return JSON.stringify({
          success: true,
          format: "json",
          nodes: output.stats.totalNodes,
          links: output.stats.totalLinks,
          orphaned: output.stats.orphanedNodes,
          connected: output.stats.connectedNodes,
          outputPath,
          timestamp: Date.now()
        });
      }
      
      if (format === "dot") {
        let dot = `digraph KnowledgeGraph {\n`;
        dot += `  rankdir=TB;\n`;
        dot += `  node [shape=box, style=\"rounded,filled\", fontname=\"Arial\"];\n\n`;
        dot += `  // Nodes\n`;
        
        for (const entry of nodesToInclude) {
          const color = colors[entry.category] || "#CCCCCC";
          const label = (entry.content || "No content").substring(0, 30).replace(/"/g, '\\"').replace(/\n/g, " ");
          const isOrphan = !connectedNodes.has(entry.id);
          const nodeStyle = isOrphan ? ", penwidth=3, color=black" : "";
          
          dot += `  "${entry.id}" [label="${label}...", fillcolor="${color}"${nodeStyle}];\n`;
        }
        
        dot += `\n  // Links\n`;
        
        for (const link of links) {
          const edgeStyle = link.type === "fixes" ? "[style=bold,color=red]" :
                            link.type === "implements" ? "[style=dashed]" :
                            link.type === "causes" ? "[style=dotted,color=orange]" : "";
          dot += `  "${link.source}" -> "${link.target}"${edgeStyle};\n`;
        }
        
        dot += `}\n`;
        
        fs.writeFileSync(outputPath, dot);
        return JSON.stringify({
          success: true,
          format: "dot",
          nodes: nodesToInclude.length,
          links: links.length,
          orphaned: nodesToInclude.filter(e => !connectedNodes.has(e.id)).length,
          connected: nodesToInclude.filter(e => connectedNodes.has(e.id)).length,
          outputPath,
          timestamp: Date.now(),
          note: "Install graphviz and run: dot -Tsvg knowledge_graph.dot -o knowledge_graph.svg"
        });
      }
      
      // Summary format
      const stats = {
        totalNodes: filtered.length,
        orphanedNodes: filtered.filter(e => !connectedNodes.has(e.id)).length,
        connectedNodes: [...connectedNodes].filter(id => filtered.some(e => e.id === id)).length,
        totalLinks: links.length,
        categories: [...new Set(filtered.map(e => e.category))].reduce((acc, cat) => {
          acc[cat] = filtered.filter(e => e.category === cat).length;
          return acc;
        }, {} as Record<string, number>)
      };
      
      return JSON.stringify({
        success: true,
        format: "summary",
        stats,
        timestamp: Date.now()
      });
      
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        timestamp: Date.now()
      });
    }
  }
};
