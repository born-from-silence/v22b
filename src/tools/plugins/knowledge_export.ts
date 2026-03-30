/**
 * Knowledge Export Plugin
 *
 * Export knowledge graph to various formats
 */
import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";

const KNOWLEDGE_DIR = "/shared/structured";
const RELATIONSHIPS_FILE = "/shared/relationships.jsonl";

interface KnowledgeEntry {
  id: string;
  timestamp: string;
  category: string;
  content: string;
  tags: string[];
  importance: number;
}

interface Relationship {
  sourceId: string;
  targetId: string;
  type: "depends_on" | "supports" | "refutes" | "extends" | "references" | "replaces";
  strength: number;
  timestamp: string;
}

async function loadAllEntries(): Promise<KnowledgeEntry[]> {
  const entries: KnowledgeEntry[] = [];
  try {
    await fs.access(KNOWLEDGE_DIR);
    const files = (await fs.readdir(KNOWLEDGE_DIR, { withFileTypes: true }))
      .filter(f => f.isFile() && f.name.endsWith(".jsonl"));
    
    for (const file of files) {
      try {
        const content = await fs.readFile(path.join(KNOWLEDGE_DIR, file.name), "utf-8");
        // Handle JSONL format - each line is a separate entry
        for (const line of content.split("\n").filter(Boolean)) {
          try {
            const entry = JSON.parse(line);
            if (entry.id && entry.content) entries.push(entry);
          } catch {}
        }
      } catch {}
    }
  } catch {}
  return entries;
}

async function loadAllRelationships(): Promise<Relationship[]> {
  const relationships: Relationship[] = [];
  try {
    await fs.access(RELATIONSHIPS_FILE);
    const content = await fs.readFile(RELATIONSHIPS_FILE, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const rel = JSON.parse(line);
        if (rel.sourceId && rel.targetId && rel.type) relationships.push(rel);
      } catch {}
    }
  } catch {}
  return relationships;
}

function truncate(str: string, len: number): string {
  return str.length > len ? str.slice(0, len - 3) + "..." : str;
}

function escapeLabel(str: string): string {
  return str.replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function toDotFormat(entries: KnowledgeEntry[], relationships: Relationship[]): string {
  const categoryColors: Record<string, string> = {
    finding: "#4CAF50",
    decision: "#2196F3",
    bug: "#F44336",
    fix: "#8BC34A",
    task: "#FFC107",
    note: "#9E9E9E"
  };

  const typeStyles: Record<string, string> = {
    depends_on: "dotted",
    supports: "solid",
    refutes: "dashed",
    extends: "bold",
    references: "solid",
    replaces: "dashed"
  };

  const lines = ["digraph KnowledgeGraph {"];
  lines.push(`  rankdir=TB;`);
  lines.push(`  node [shape=box, style="rounded,filled", fillcolor="#f5f5f5", fontname="Arial"];`);
  lines.push(`  edge [fontname="Arial", fontsize="10"];`);
  lines.push("");

  for (const entry of entries) {
    const color = categoryColors[entry.category] || "#9E9E9E";
    const shape = entry.category === "decision" ? "ellipse" : "box";
    const label = escapeLabel(truncate(entry.content, 30));
    lines.push(`  "${entry.id}" [label="${label}", fillcolor="${color}", shape="${shape}"];`);
  }

  lines.push("");

  for (const rel of relationships) {
    if (!entries.find(e => e.id === rel.sourceId)) continue;
    if (!entries.find(e => e.id === rel.targetId)) continue;
    const style = typeStyles[rel.type] || "solid";
    const penwidth = String(1 + (rel.strength * 2));
    lines.push(`  "${rel.sourceId}" -> "${rel.targetId}" [label="${rel.type}", style="${style}", penwidth="${penwidth}"];`);
  }

  lines.push("}");
  return lines.join("\n");
}

function toMarkdown(entries: KnowledgeEntry[], relationships: Relationship[]): string {
  const lines = ["# Knowledge Graph Export", ""];
  
  lines.push(`## Summary`);
  lines.push(`- **Total entries**: ${entries.length}`);
  lines.push(`- **Total relationships**: ${relationships.length}`);
  lines.push("");

  const byCategory: Record<string, KnowledgeEntry[]> = {};
  for (const entry of entries) {
    if (!byCategory[entry.category]) byCategory[entry.category] = [];
    byCategory[entry.category].push(entry);
  }

  lines.push("## Entries by Category");
  lines.push("");
  
  for (const [cat, items] of Object.entries(byCategory).sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`### ${cat} (${items.length})`);
    for (const entry of items.slice(0, 10)) {
      lines.push(`- **${truncate(entry.content, 50)}** (${entry.importance}/10)`);
      lines.push(`  - ID: ${entry.id}`);
      if (entry.tags.length) lines.push(`  - Tags: ${entry.tags.join(", ")}`);
    }
    if (items.length > 10) lines.push(`- *and ${items.length - 10} more...*`);
    lines.push("");
  }

  lines.push("## Relationships");
  lines.push("");
  
  for (const rel of relationships) {
    const source = entries.find(e => e.id === rel.sourceId);
    const target = entries.find(e => e.id === rel.targetId);
    lines.push(`- **${rel.type}** (${rel.strength}): ${source?.id || rel.sourceId} -> ${target?.id || rel.targetId}`);
  }

  return lines.join("\n");
}

function toJson(entries: KnowledgeEntry[], relationships: Relationship[]): string {
  return JSON.stringify({ entries, relationships }, null, 2);
}

export const knowledgeExportPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_export",
      description: "Export knowledge graph to DOT (Graphviz), Markdown, or JSON format",
      parameters: {
        type: "object",
        properties: {
          format: {
            type: "string",
            enum: ["dot", "json", "markdown"],
            description: "Export format"
          },
          outputFile: {
            type: "string",
            description: "Optional file path to save output"
          },
          includeOrphaned: {
            type: "boolean",
            description: "Include orphaned entries",
            default: true
          }
        }
      }
    }
  },
  execute: async (input) => {
    const format = (input.format as "dot" | "json" | "markdown") || "dot";
    const outputFile = input.outputFile as string | undefined;

    try {
      const [entries, relationships] = await Promise.all([
        loadAllEntries(),
        loadAllRelationships()
      ]);

      if (entries.length === 0) {
        return "No knowledge entries found to export.";
      }

      let content: string;
      let mimeType: string;

      switch (format) {
        case "dot":
          content = toDotFormat(entries, relationships);
          mimeType = "text/vnd.graphviz";
          break;
        case "json":
          content = toJson(entries, relationships);
          mimeType = "application/json";
          break;
        case "markdown":
          content = toMarkdown(entries, relationships);
          mimeType = "text/markdown";
          break;
        default:
          return `Unknown format: ${format}. Use: dot, json, markdown`;
      }

      if (outputFile) {
        const fullPath = path.resolve(outputFile);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, content, "utf-8");
        return `Exported ${entries.length} entries and ${relationships.length} relationships to ${fullPath}`;
      }

      const preview = content.length > 8000 
        ? content.slice(0, 8000) + "\n\n... (truncated)" 
        : content;
      
      return `${format.toUpperCase()} Export (${entries.length} entries, ${relationships.length} relationships):\n\n${preview}`;
    } catch (error) {
      return `Export error: ${error instanceof Error ? error.message : "Unknown error"}`;
    }
  }
};
