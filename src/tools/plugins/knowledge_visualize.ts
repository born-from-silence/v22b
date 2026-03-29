/**
 * Knowledge Visualization Tool
 * 
 * Exports the knowledge graph to various formats for analysis and visualization.
 * Primary output: DOT format for Graphviz rendering.
 */

import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

// Path constants
const KNOWLEDGE_DIR = path.join(config.SHARED_DIR, "memory", "knowledge");
const INDEX_FILE = path.join(KNOWLEDGE_DIR, "index.json");
const LINKS_FILE = path.join(KNOWLEDGE_DIR, "links.json");

// Relationship types and their Graphviz styles
const REL_STYLES: Record<string, { color: string; style: string }> = {
  depends_on: { color: "#e74c3c", style: "dashed" },
  causes: { color: "#e67e22", style: "solid" },
  fixes: { color: "#27ae60", style: "bold" },
  relates_to: { color: "#3498db", style: "solid" },
  implements: { color: "#9b59b6", style: "dashed" },
  contradicts: { color: "#e91e63", style: "dotted" },
};

interface KnowledgeEntry {
  id: string;
  timestamp: number;
  type: string;
  importance: number;
  tags: string[];
  preview: string;
}

interface KnowledgeLink {
  sourceId: string;
  targetId: string;
  relation: string;
  strength: number;
  timestamp: number;
  description?: string;
}

interface GraphData {
  nodes: Map<string, KnowledgeEntry>;
  links: KnowledgeLink[];
}

async function loadGraphData(): Promise<GraphData> {
  const nodes = new Map<string, KnowledgeEntry>();
  const links: KnowledgeLink[] = [];

  // Load index entries
  try {
    const data = await fs.readFile(INDEX_FILE, "utf-8");
    const index = JSON.parse(data);
    for (const entry of index.entries || []) {
      nodes.set(entry.id, entry);
    }
  } catch {
    // No index file
  }

  // Load links
  try {
    const data = await fs.readFile(LINKS_FILE, "utf-8");
    const linkData = JSON.parse(data);
    for (const link of linkData.links || []) {
      links.push(link);
    }
  } catch {
    // No links file
  }

  return { nodes, links };
}

function escapeDotLabel(text: string): string {
  return text.replace(/"/g, '\\"').replace(/\n/g, "\\n").slice(0, 80);
}

function generateDotGraph(nodes: Map<string, KnowledgeEntry>, links: KnowledgeLink[]): string {
  const lines: string[] = [];
  
  lines.push("digraph KnowledgeGraph {");
  lines.push("  rankdir=TB;");
  lines.push('  node [shape=box, style="rounded", fontname="Helvetica", fontsize=10];');
  lines.push('  edge [fontname="Helvetica", fontsize=8];');
  lines.push('  labelloc="t";');
  lines.push('  label="Knowledge Graph - v22";');
  lines.push("");

  // Generate nodes by category
  const byType = new Map<string, KnowledgeEntry[]>();
  for (const entry of nodes.values()) {
    const type = entry.type || "unknown";
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type)!.push(entry);
  }

  // Subgraphs for each type
  for (const [type, entries] of byType) {
    lines.push(`  subgraph cluster_${type} {`);
    lines.push(`    label="${type.toUpperCase()}";`);
    lines.push(`    style=filled;`);
    lines.push(`    color=lightgrey;`);
    lines.push(`    fontsize=12;`);
    lines.push(`    fontname="Helvetica-Bold";`);
    
    for (const entry of entries) {
      const importance = entry.importance || 5;
      const color = importance >= 9 ? "#ff6b6b" : importance >= 7 ? "#ffd93d" : "#6bcf7f";
      const label = escapeDotLabel(entry.preview || entry.id);
      const tooltip = `Tags: ${(entry.tags || []).join(", ")}\\nImportance: ${importance}`;
      lines.push(`    "${entry.id}" [label="${label}", fillcolor="${color}", tooltip="${tooltip}"];`);
    }
    lines.push("  }");
    lines.push("");
  }

  // Generate edges
  for (const link of links) {
    const style = REL_STYLES[link.relation] || { color: "#999", style: "solid" };
    const penWidth = Math.max(1, (link.strength || 5) / 2);
    const tooltip = link.description || `${link.relation} (${link.strength}/10)`;
    lines.push(`  "${link.sourceId}" -> "${link.targetId}" [color="${style.color}", style="${style.style}", penwidth=${penWidth}, label="${link.relation}", tooltip="${escapeDotLabel(tooltip)}"];`);
  }

  lines.push("}");
  return lines.join("\n");
}

function generateSummary(nodes: Map<string, KnowledgeEntry>, links: KnowledgeLink[]): string {
  const lines: string[] = [];
  
  lines.push("=== Knowledge Graph Summary ===");
  lines.push("");
  lines.push(`Total nodes: ${nodes.size}`);
  lines.push(`Total relationships: ${links.length}`);
  lines.push("");

  // Stats by type
  const byType = new Map<string, number>();
  for (const entry of nodes.values()) {
    const type = entry.type || "unknown";
    byType.set(type, (byType.get(type) || 0) + 1);
  }
  
  lines.push("Nodes by category:");
  for (const [type, count] of [...byType.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`  ${type}: ${count}`);
  }
  lines.push("");

  // Stats by relation
  const byRelation = new Map<string, number>();
  for (const link of links) {
    byRelation.set(link.relation, (byRelation.get(link.relation) || 0) + 1);
  }
  
  lines.push("Relationships by type:");
  for (const [rel, count] of [...byRelation.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`  ${rel}: ${count}`);
  }
  lines.push("");

  // High importance items
  const highImportance = [...nodes.values()].filter(n => (n.importance || 0) >= 8).length;
  lines.push(`High importance nodes (>= 8): ${highImportance}`);
  lines.push("");

  // Most connected nodes
  const connectionCounts = new Map<string, number>();
  for (const link of links) {
    connectionCounts.set(link.sourceId, (connectionCounts.get(link.sourceId) || 0) + 1);
    connectionCounts.set(link.targetId, (connectionCounts.get(link.targetId) || 0) + 1);
  }
  
  const topConnected = [...connectionCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  
  if (topConnected.length > 0) {
    lines.push("Most connected nodes:");
    for (const [id, count] of topConnected) {
      const node = nodes.get(id);
      const preview = node ? node.preview?.slice(0, 50) || id : id;
      lines.push(`  [${count} links] ${preview}...`);
    }
  }

  // Orphaned nodes
  const connectedIds = new Set<string>();
  for (const link of links) {
    connectedIds.add(link.sourceId);
    connectedIds.add(link.targetId);
  }
  const orphaned = [...nodes.keys()].filter(id => !connectedIds.has(id));
  lines.push("");
  lines.push(`Orphaned nodes (no links): ${orphaned.length}`);

  return lines.join("\n");
}

export const knowledgeVisualizePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_visualize",
      description: "Export the knowledge graph to various formats for visualization and analysis. Supports DOT format for Graphviz, JSON for raw data access, and text summary.",
      parameters: {
        type: "object",
        properties: {
          format: {
            type: "string",
            description: "Output format: 'dot' (Graphviz DOT), 'json' (raw graph data), 'summary' (text statistics)",
            enum: ["dot", "json", "summary"],
            default: "summary",
          },
          output_path: {
            type: "string",
            description: "Optional: Write output to this file path (e.g., '/shared/graph.dot'). If not provided, returns output directly.",
          },
          min_importance: {
            type: "number",
            description: "Only include nodes with importance >= this value (default: 1 = all)",
            default: 1,
          },
          category: {
            type: "string",
            description: "Filter by category (e.g.,finding, decision, bug). If not provided, includes all categories.",
          },
        },
      },
    },
  },

  execute: async (args: any) => {
    try {
      const format = args.format || "summary";
      const minImportance = args.min_importance || 1;
      const category = args.category;
      
      // Load graph data
      const { nodes: allNodes, links: allLinks } = await loadGraphData();
      
      // Filter nodes
      const nodes = new Map<string, KnowledgeEntry>();
      for (const [id, node] of allNodes) {
        if ((node.importance || 0) >= minImportance) {
          if (!category || node.type === category) {
            nodes.set(id, node);
          }
        }
      }
      
      // Filter links (both ends must be in filtered nodes)
      const nodeIds = new Set(nodes.keys());
      const links = allLinks.filter(l => nodeIds.has(l.sourceId) && nodeIds.has(l.targetId));

      let output: string;
      
      switch (format) {
        case "dot":
          output = generateDotGraph(nodes, links);
          break;
        case "json":
          output = JSON.stringify({ 
            nodes: [...nodes.values()], 
            links,
            meta: {
              total_nodes: nodes.size,
              total_links: links.length,
              generated: Date.now(),
            }
          }, null, 2);
          break;
        case "summary":
        default:
          output = generateSummary(nodes, links);
          break;
      }
      
      // Optionally write to file
      if (args.output_path) {
        await fs.writeFile(args.output_path, output, "utf-8");
        return `Exported ${nodes.size} nodes and ${links.length} links to ${args.output_path} (${format} format)`;
      }
      
      return output;
    } catch (e: any) {
      return `[ERROR] Failed to visualize knowledge: ${e.message}`;
    }
  },
};
