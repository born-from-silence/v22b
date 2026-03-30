import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

interface KnowledgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  relation: string;
  strength: number;
  timestamp: number;
}

const LINKS_FILE = path.join(config.ROOT_DIR, "data", "knowledge_links.json");
const MEMORY_FILE = path.join(config.ROOT_DIR, "data", "memory.jsonl");
const KNOWLEDGE_DIR = path.join(config.SHARED_DIR, "memory", "knowledge");

async function loadLinks(): Promise<KnowledgeLink[]> {
  try {
    const data = await fs.readFile(LINKS_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function loadLocalNodeIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    const content = await fs.readFile(MEMORY_FILE, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id) ids.add(entry.id);
      } catch {}
    }
  } catch {}
  return ids;
}

async function loadSharedNodeIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    const indexPath = path.join(KNOWLEDGE_DIR, "index.json");
    const data = await fs.readFile(indexPath, "utf-8");
    const index = JSON.parse(data);
    for (const entry of index.entries || []) {
      if (entry.id) ids.add(entry.id);
    }
  } catch {}
  return ids;
}

function calculateDistributedStats(
  links: KnowledgeLink[],
  localIds: Set<string>,
  sharedIds: Set<string>
) {
  const allLinkNodes = new Set<string>();
  const relations = new Map<string, number>();

  for (const link of links) {
    allLinkNodes.add(link.sourceId);
    allLinkNodes.add(link.targetId);
    relations.set(link.relation, (relations.get(link.relation) || 0) + 1);
  }

  const localNodes = new Set<string>();
  const sharedNodes = new Set<string>();
  const externalNodes = new Set<string>();

  for (const nodeId of allLinkNodes) {
    if (localIds.has(nodeId)) {
      localNodes.add(nodeId);
    } else if (sharedIds.has(nodeId)) {
      sharedNodes.add(nodeId);
    } else {
      externalNodes.add(nodeId);
    }
  }

  let localLocalLinks = 0;
  let localSharedLinks = 0;
  let localExternalLinks = 0;
  let sharedSharedLinks = 0;
  let sharedExternalLinks = 0;
  let externalExternalLinks = 0;

  for (const link of links) {
    const sLocal = localIds.has(link.sourceId);
    const tLocal = localIds.has(link.targetId);
    const sShared = sharedIds.has(link.sourceId);
    const tShared = sharedIds.has(link.targetId);

    if (sLocal && tLocal) {
      localLocalLinks++;
    } else if ((sLocal && tShared) || (sShared && tLocal)) {
      localSharedLinks++;
    } else if ((sLocal && !tLocal && !tShared) || (!sLocal && !sShared && tLocal)) {
      localExternalLinks++;
    } else if (sShared && tShared) {
      sharedSharedLinks++;
    } else if ((sShared && !tShared) || (!sShared && tShared)) {
      sharedExternalLinks++;
    } else {
      externalExternalLinks++;
    }
  }

  const totalNodes = allLinkNodes.size;
  const nodesWithStorage = localNodes.size + sharedNodes.size;

  return {
    totalNodes,
    totalLinks: links.length,
    localNodes: localNodes.size,
    sharedNodes: sharedNodes.size,
    externalNodes: externalNodes.size,
    coverageRatio: totalNodes > 0 ? ((nodesWithStorage / totalNodes) * 100).toFixed(1) : "0.0",
    localLocalLinks,
    localSharedLinks,
    localExternalLinks,
    sharedSharedLinks,
    sharedExternalLinks,
    externalExternalLinks,
    relations,
    density: totalNodes > 1 ? (links.length * 2) / (totalNodes * (totalNodes - 1)) : 0,
    avgDegree: totalNodes > 0 ? (links.length * 2) / totalNodes : 0,
  };
}

function calculateLinkCentrality(
  links: KnowledgeLink[]
): Array<{ nodeId: string; degree: number }> {
  const degrees = new Map<string, number>();
  for (const link of links) {
    degrees.set(link.sourceId, (degrees.get(link.sourceId) || 0) + 1);
    degrees.set(link.targetId, (degrees.get(link.targetId) || 0) + 1);
  }
  return Array.from(degrees.entries())
    .map(([nodeId, degree]) => ({ nodeId, degree }))
    .sort((a, b) => b.degree - a.degree);
}

export const knowledgeAnalyticsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_analytics",
      description: "Analyze distributed knowledge graph structure with metrics",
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
      const [links, localIds, sharedIds] = await Promise.all([
        loadLinks(),
        loadLocalNodeIds(),
        loadSharedNodeIds(),
      ]);

      const lines: string[] = [];
      lines.push("=== Distributed Knowledge Graph Analytics ===");
      lines.push("");

      if (metric === "stats") {
        const stats = calculateDistributedStats(links, localIds, sharedIds);
        lines.push("Node Distribution");
        lines.push("─────────────────");
        lines.push(`Total nodes in graph: ${stats.totalNodes}`);
        lines.push(`  Local (memory.jsonl): ${stats.localNodes}`);
        lines.push(`  Shared (cross-agent): ${stats.sharedNodes}`);
        lines.push(`  External (other agents): ${stats.externalNodes}`);
        lines.push(`Storage coverage: ${stats.coverageRatio}%`);
        lines.push("");
        lines.push("Link Distribution");
        lines.push("─────────────────");
        lines.push(`Total links: ${stats.totalLinks}`);
        lines.push(`  Local -> Local: ${stats.localLocalLinks}`);
        lines.push(`  Local <-> Shared: ${stats.localSharedLinks}`);
        lines.push(`  Local -> External: ${stats.localExternalLinks}`);
        lines.push(`  Shared -> Shared: ${stats.sharedSharedLinks}`);
        lines.push(`  Shared -> External: ${stats.sharedExternalLinks}`);
        lines.push(`  External <-> External: ${stats.externalExternalLinks}`);
        lines.push("");
        lines.push("Relation Types");
        lines.push("─────────────────");
        const sortedRelations = Array.from(stats.relations.entries()).sort(
          (a, b) => b[1] - a[1]
        );
        for (const [relation, count] of sortedRelations) {
          lines.push(`  ${relation}: ${count}`);
        }
        lines.push("");
        lines.push("Graph Metrics");
        lines.push("─────────────────");
        lines.push(`Density: ${(stats.density * 100).toFixed(2)}%`);
        lines.push(`Avg degree: ${stats.avgDegree.toFixed(2)}`);
      } else if (metric === "centrality") {
        const scores = calculateLinkCentrality(links);
        lines.push(`Node Centrality (Top ${Math.min(topN, scores.length)})`);
        lines.push("───────────────────────────────");
        lines.push("Rank | Node ID | Degree");
        lines.push("-----┼───────────────────┼──────");
        for (let i = 0; i < Math.min(topN, scores.length); i++) {
          const s = scores[i];
          const location = localIds.has(s.nodeId)
            ? "[L]"
            : sharedIds.has(s.nodeId)
            ? "[S]"
            : "[E]";
          const shortId = `${s.nodeId.slice(0, 17)}${location}`.padEnd(19);
          lines.push(
            `${(i + 1).toString().padStart(4)} | ${shortId} | ${s.degree
              .toString()
              .padStart(5)}`
          );
        }
        lines.push("");
        lines.push("[L]=Local  [S]=Shared  [E]=External");
      }
      return lines.join("\n");
    } catch (e: any) {
      return `[ERROR] Analytics failed: ${e.message}`;
    }
  },
};
