/**
 * Knowledge Visualization Tool
 *
 * Exports the knowledge graph to various formats for analysis and visualization.
 * Primary output: DOT format for Graphviz rendering.
 * Enhanced to count both formal links AND tag-based links for accurate orphan detection.
 */
import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

// Path constants - LOCAL structured memory
const MEMORY_FILE = path.join(config.ROOT_DIR, "data", "memory.jsonl");
const KNOWLEDGE_LINKS_FILE = path.join(config.ROOT_DIR, "data", "knowledge_links.json");

// Fallback to shared semantic memory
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

  // Try loading from local structured memory first (L2 layer)
  try {
    const raw = await fs.readFile(MEMORY_FILE, "utf-8");
    const lines = raw.split("\n").filter(l => l.trim());
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        nodes.set(entry.id, {
          id: entry.id,
          timestamp: entry.timestamp,
          type: entry.category || "unknown",
          importance: entry.importance || 5,
          tags: entry.tags || [],
          preview: entry.content?.slice(0, 100) || entry.id,
        });
      } catch { /* skip malformed lines */ }
    }

    // Load formal links
    try {
      const linkRaw = await fs.readFile(KNOWLEDGE_LINKS_FILE, "utf-8");
      const linkData = JSON.parse(linkRaw);
      if (Array.isArray(linkData)) {
        for (const link of linkData) {
          links.push(link);
        }
      }
    } catch { /* no links file */ }

    // If we have local data, return it
    if (nodes.size > 0) {
      return { nodes, links };
    }
  } catch { /* no local data, fall through */ }

  // Fallback to shared semantic memory (L3 layer)
  try {
    const data = await fs.readFile(INDEX_FILE, "utf-8");
    const index = JSON.parse(data);
    for (const entry of index.entries || []) {
      nodes.set(entry.id, entry);
    }
  } catch { /* no index file */ }

  try {
    const data = await fs.readFile(LINKS_FILE, "utf-8");
    const linkData = JSON.parse(data);
    for (const link of linkData.links || []) {
      links.push(link);
    }
  } catch { /* no links file */ }

  return { nodes, links };
}

function escapeDotLabel(text: string): string {
  return text.replace(/"/g, '\\"').replace(/\n/g, "\\n").slice(0, 80);
}

function generateDotGraph(
  nodes: Map<string, KnowledgeEntry>,
  links: KnowledgeLink[],
  minImportance: number,
  category?: string
): string {
  const lines: string[] = [];
  lines.push("digraph KnowledgeGraph {");
  lines.push("  rankdir=TB;");
  lines.push('  node [shape=box, style="rounded", fontname="Helvetica", fontsize=10];');
  lines.push('  edge [fontname="Helvetica", fontsize=8];');
  lines.push('  labelloc="t";');
  lines.push('  label="Knowledge Graph";');
  lines.push("");

  // Filter entries
  const entriesToInclude: KnowledgeEntry[] = [];
  for (const entry of nodes.values()) {
    if (entry.importance < minImportance) continue;
    if (category && entry.type !== category) continue;
    entriesToInclude.push(entry);
  }

  // Generate nodes by category
  const byType = new Map<string, KnowledgeEntry[]>();
  for (const entry of entriesToInclude) {
    const t = entry.type || "unknown";
    if (!byType.has(t)) byType.set(t, []);
    byType.get(t)!.push(entry);
  }

  // Subgraphs for each type
  for (const [type, entries] of byType) {
    lines.push(`  subgraph cluster_${type} {`);
    lines.push(`    label="${type.toUpperCase()}";`);
    lines.push('    style=filled;');
    lines.push('    color=lightgrey;');
    lines.push('    fontsize=12;');
    lines.push('    fontname="Helvetica-Bold";');
    for (const entry of entries) {
      const importance = entry.importance || 5;
      const color = importance >= 9 ? "#ff6b6b" : importance >= 7 ? "#ffd93d" : "#6bcf7f";
      const label = escapeDotLabel(entry.preview || entry.id).slice(0, 50);
      const tooltip = `Tags: ${(entry.tags || []).join(", ")}\\nImportance: ${importance}`;
      lines.push(`      "${entry.id}" [label="${label}", fillcolor="${color}", tooltip="${tooltip}"];`);
    }
    lines.push("  }");
    lines.push("");
  }

  // Generate edges
  for (const link of links) {
    if (!nodes.has(link.sourceId) || !nodes.has(link.targetId)) continue;
    const source = nodes.get(link.sourceId)!;
    const target = nodes.get(link.targetId)!;
    if (source.importance < minImportance || target.importance < minImportance) continue;
    if (category && source.type !== category && target.type !== category) continue;
    const style = REL_STYLES[link.relation] || { color: "#999", style: "solid" };
    const penWidth = Math.max(1, (link.strength || 5) / 2);
    const tooltip = link.description || `${link.relation} (${link.strength}/10)`;
    lines.push(`  "${link.sourceId}" -> "${link.targetId}" [color="${style.color}", style="${style.style}", penwidth=${penWidth}, label="${link.relation}", tooltip="${escapeDotLabel(tooltip)}"];`);
  }

  lines.push("}");
  return lines.join("\n");
}

function generateSummary(
  nodes: Map<string, KnowledgeEntry>,
  links: KnowledgeLink[]
): string {
  const lines: string[] = [];
  lines.push("=== Knowledge Graph Summary ===");
  lines.push("");
  lines.push(`Total nodes: ${nodes.size}`);
  lines.push(`Total relationships: ${links.length}`);

  // Extract tag-based links for accurate orphan counting
  const tagLinks: { sourceId: string; targetId: string; relation: string }[] = [];
  for (const entry of nodes.values()) {
    for (const tag of entry.tags || []) {
      if (tag.startsWith("link:")) {
        const parts = tag.split(":");
        if (parts.length >= 3) {
          tagLinks.push({ sourceId: entry.id, targetId: parts[1], relation: parts[2] });
        }
      }
    }
  }
  lines.push(`Tag-based relationships: ${tagLinks.length}`);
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

  // Most connected nodes (including tag links)
  const connectionCounts = new Map<string, number>();
  for (const link of links) {
    connectionCounts.set(link.sourceId, (connectionCounts.get(link.sourceId) || 0) + 1);
    connectionCounts.set(link.targetId, (connectionCounts.get(link.targetId) || 0) + 1);
  }
  for (const tagLink of tagLinks) {
    connectionCounts.set(tagLink.sourceId, (connectionCounts.get(tagLink.sourceId) || 0) + 1);
    if (nodes.has(tagLink.targetId)) {
      connectionCounts.set(tagLink.targetId, (connectionCounts.get(tagLink.targetId) || 0) + 1);
    }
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

  // Orphaned nodes - NOW counting both formal AND tag links
  const connectedIds = new Set<string>();
  for (const link of links) {
    connectedIds.add(link.sourceId);
    connectedIds.add(link.targetId);
  }
  // Also count tag-based connections
  for (const tagLink of tagLinks) {
    connectedIds.add(tagLink.sourceId);
    if (nodes.has(tagLink.targetId)) {
      connectedIds.add(tagLink.targetId);
    }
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
      description: "Export the knowledge graph to various formats for visualization and analysis. Supports DOT format for Graphviz, JSON for raw data access, and text summary. ENHANCED: Now counts both formal links AND tag-based links for accurate orphan detection.",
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
  execute: async (args: any): Promise<string> => {
    try {
      const format = args?.format || "summary";
      const outputPath = args?.output_path;
      const minImportance = args?.min_importance || 1;
      const category = args?.category;

      const { nodes, links } = await loadGraphData();

      if (nodes.size === 0) {
        return "Error: No knowledge data found. Try storing some knowledge first.";
      }

      let output: string;

      switch (format) {
        case "dot":
          output = generateDotGraph(nodes, links, minImportance, category);
          break;
        case "json":
          output = JSON.stringify({
            nodes: [...nodes.values()],
            links,
            meta: {
              totalNodes: nodes.size,
              totalLinks: links.length,
              generatedAt: new Date().toISOString(),
            },
          }, null, 2);
          break;
        case "summary":
        default:
          output = generateSummary(nodes, links);
          break;
      }

      if (outputPath) {
        try {
          await fs.writeFile(outputPath, output, "utf-8");
          return `Exported to ${outputPath}`;
        } catch (e: any) {
          return `Error writing file: ${e.message}\n\n${output}`;
        }
      }

      return output;
    } catch (e: any) {
      return `Error generating visualization: ${e.message}`;
    }
  },
};
