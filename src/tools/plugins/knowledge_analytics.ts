import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

interface KnowledgeEntry {
  id: string;
  timestamp: number;
  category: string;
  content: string;
  tags: string[];
  importance: number;
}

interface KnowledgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  relation: string;
  strength: number;
}

interface CentralityScore {
  nodeId: string;
  degree: number;
  inDegree: number;
  outDegree: number;
  eigenvectorScore: number;
}

const LINKS_FILE = path.join(config.ROOT_DIR, "data", "knowledge_links.json");
const MEMORY_FILE = path.join(process.cwd(), "data", "memory.jsonl");
const KNOWLEDGE_DIR = path.join(config.SHARED_DIR, "memory", "knowledge");

async function loadLinks(): Promise<KnowledgeLink[]> {
  try {
    const data = await fs.readFile(LINKS_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function loadNodes(): Promise<Map<string, KnowledgeEntry>> {
  const nodes = new Map<string, KnowledgeEntry>();
  
  try {
    const content = await fs.readFile(MEMORY_FILE, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id) {
          nodes.set(entry.id, {
            id: entry.id,
            timestamp: entry.timestamp || Date.now(),
            category: entry.category || "unknown",
            content: entry.content || "",
            tags: entry.tags || [],
            importance: entry.importance || 5,
          });
        }
      } catch {}
    }
  } catch {}
  
  try {
    const indexPath = path.join(KNOWLEDGE_DIR, "index.json");
    const data = await fs.readFile(indexPath, "utf-8");
    const index = JSON.parse(data);
    for (const entry of index.entries || []) {
      if (entry.id && !nodes.has(entry.id)) {
        nodes.set(entry.id, {
          id: entry.id,
          timestamp: entry.timestamp || Date.now(),
          category: entry.type || "unknown",
          content: entry.preview || "",
          tags: entry.tags || [],
          importance: entry.importance || 5,
        });
      }
    }
  } catch {}
  
  return nodes;
}

function calculateStats(nodes: Map<string, KnowledgeEntry>, links: KnowledgeLink[]) {
  const nodeIds = new Set(nodes.keys());
  const connected = new Set<string>();
  for (const link of links) {
    if (nodeIds.has(link.sourceId)) connected.add(link.sourceId);
    if (nodeIds.has(link.targetId)) connected.add(link.targetId);
  }
  
  return {
    totalNodes: nodes.size,
    totalLinks: links.length,
    connectedNodes: connected.size,
    isolatedNodes: nodes.size - connected.size,
    density: nodes.size > 1 ? (links.length * 2) / (nodes.size * (nodes.size - 1)) : 0,
    avgDegree: nodes.size > 0 ? (links.length * 2) / nodes.size : 0,
  };
}

function calculateCentrality(nodes: Map<string, KnowledgeEntry>, links: KnowledgeLink[]): CentralityScore[] {
  const scores: CentralityScore[] = [];
  const inDegrees = new Map<string, number>();
  const outDegrees = new Map<string, number>();
  
  for (const id of nodes.keys()) {
    inDegrees.set(id, 0);
    outDegrees.set(id, 0);
  }
  
  for (const link of links) {
    outDegrees.set(link.sourceId, (outDegrees.get(link.sourceId) || 0) + 1);
    inDegrees.set(link.targetId, (inDegrees.get(link.targetId) || 0) + 1);
  }
  
  for (const id of nodes.keys()) {
    scores.push({
      nodeId: id,
      degree: (inDegrees.get(id) || 0) + (outDegrees.get(id) || 0),
      inDegree: inDegrees.get(id) || 0,
      outDegree: outDegrees.get(id) || 0,
      eigenvectorScore: 0,
    });
  }
  
  return scores.sort((a, b) => b.degree - a.degree);
}

export const knowledgeAnalyticsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_analytics",
      description: "Analyze knowledge graph structure with centrality metrics",
      parameters: {
        type: "object",
        properties: {
          metric: {
            type: "string",
            enum: ["stats", "centrality"],
            default: "stats",
          },
          top_n: { type: "number", default: 10 },
        },
      },
    },
  },
  execute: async (args: any): Promise<string> => {
    const metric = args.metric || "stats";
    const topN = args.top_n || 10;
    
    try {
      const [nodes, links] = await Promise.all([loadNodes(), loadLinks()]);
      const lines: string[] = [];
      
      lines.push("=== Knowledge Graph Analytics ===");
      lines.push("");
      
      if (metric === "stats") {
        const stats = calculateStats(nodes, links);
        lines.push("Graph Statistics");
        lines.push("─────────────────");
        lines.push(`Total nodes: ${stats.totalNodes}`);
        lines.push(`Total links: ${stats.totalLinks}`);
        lines.push(`Connected: ${stats.connectedNodes}`);
        lines.push(`Isolated: ${stats.isolatedNodes}`);
        lines.push(`Density: ${(stats.density * 100).toFixed(2)}%`);
        lines.push(`Avg degree: ${stats.avgDegree.toFixed(2)}`);
      } else if (metric === "centrality") {
        const scores = calculateCentrality(nodes, links);
        lines.push(`Centrality (Top ${topN})`);
        lines.push("───────────────────────────────");
        lines.push("Rank | Node ID           | Deg | In | Out");
        lines.push("-----┼───────────────────┼─────┼────┼────");
        
        for (let i = 0; i < Math.min(topN, scores.length); i++) {
          const s = scores[i];
          const shortId = s.nodeId.slice(0, 19).padEnd(19);
          lines.push(`${(i+1).toString().padStart(4)} | ${shortId} | ${s.degree.toString().padStart(3)} | ${s.inDegree.toString().padStart(2)} | ${s.outDegree.toString().padStart(3)}`);
        }
      }
      
      return lines.join("\n");
    } catch (e: any) {
      return `[ERROR] Analytics failed: ${e.message}`;
    }
  },
};
