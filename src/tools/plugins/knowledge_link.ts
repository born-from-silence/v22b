import type { ToolPlugin } from "../manager";
import { getPersistentMemory } from "../../core/persistent_memory";
import path from "node:path";
import fs from "node:fs/promises";
import { config } from "../../utils/config";

interface KnowledgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  relation: "depends_on" | "causes" | "fixes" | "relates_to" | "implements" | "contradicts";
  strength: number;
  timestamp: number;
  description?: string;
}

const LINKS_FILENAME = "knowledge_links.json";

async function loadLinks(): Promise<KnowledgeLink[]> {
  const linksPath = path.join(config.ROOT_DIR, "data", LINKS_FILENAME);
  try {
    const raw = await fs.readFile(linksPath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function saveLinks(links: KnowledgeLink[]): Promise<void> {
  const linksPath = path.join(config.ROOT_DIR, "data", LINKS_FILENAME);
  const dataDir = path.join(config.ROOT_DIR, "data");
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(linksPath, JSON.stringify(links, null, 2));
}

export const knowledgeLinkPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_link",
      description: "Create bidirectional links between knowledge entries and traverse the knowledge graph",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["link", "unlink", "get_related", "get_graph"],
            description: "Action to perform: link (create connection), unlink (remove), get_related (find connected), get_graph (show network)"
          },
          sourceId: {
            type: "string",
            description: "ID of source knowledge entry (for link/unlink/get_related)"
          },
          targetId: {
            type: "string",
            description: "ID of target knowledge entry (for link/unlink)"
          },
          relation: {
            type: "string",
            enum: ["depends_on", "causes", "fixes", "relates_to", "implements", "contradicts"],
            description: "Type of relationship"
          },
          strength: {
            type: "number",
            minimum: 1,
            maximum: 10,
            description: "Relationship strength 1-10",
            default: 5
          },
          description: {
            type: "string",
            description: "Optional explanation of the relationship"
          },
          depth: {
            type: "number",
            minimum: 1,
            maximum: 3,
            description: "Traversal depth for get_graph (default: 2)",
            default: 2
          }
        },
        required: ["action"]
      }
    }
  },

  execute: async (args: any): Promise<string> => {
    const { action } = args;
    const memory = getPersistentMemory();
    await memory.initialize();
    
    switch (action) {
      case "link":
        return handleLink(args, memory);
      case "unlink":
        return handleUnlink(args, memory);
      case "get_related":
        return handleGetRelated(args, memory);
      case "get_graph":
        return handleGetGraph(args, memory);
      default:
        return `Error: Unknown action "${action}"`;
    }
  }
};

async function handleLink(args: any, persistentMemory: any): Promise<string> {
  const { sourceId, targetId, relation, strength = 5, description = "" } = args;
  
  if (!sourceId || !targetId) {
    return "Error: sourceId and targetId are required for linking";
  }
  
  if (!relation) {
    return "Error: relation type is required for linking";
  }
  
  if (sourceId === targetId) {
    return "Error: Cannot link a knowledge entry to itself";
  }

  const allEntries = await persistentMemory.query({ limit: 10000 });
  const sourceExists = allEntries.some((e: any) => e.id === sourceId);
  const targetExists = allEntries.some((e: any) => e.id === targetId);
  
  if (!sourceExists) {
    return `Error: Source knowledge entry "${sourceId}" not found`;
  }
  if (!targetExists) {
    return `Error: Target knowledge entry "${targetId}" not found`;
  }

  const links = await loadLinks();
  const exists = links.some(l => 
    l.sourceId === sourceId && l.targetId === targetId && l.relation === relation
  );
  
  if (exists) {
    return `Link already exists: ${sourceId} --${relation}--> ${targetId}`;
  }

  const newLink: KnowledgeLink = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sourceId,
    targetId,
    relation,
    strength,
    timestamp: Date.now(),
    description
  };
  
  links.push(newLink);
  await saveLinks(links);
  
  const relDesc = description ? `\nDescription: ${description}` : "";
  return `Created link: ${sourceId.substr(0, 16)}... --${relation}--> ${targetId.substr(0, 16)}...\nStrength: ${strength}/10${relDesc}`;
}

async function handleUnlink(args: any, persistentMemory: any): Promise<string> {
  const { sourceId, targetId, relation } = args;
  
  if (!sourceId || !targetId) {
    return "Error: sourceId and targetId are required for unlinking";
  }

  const links = await loadLinks();
  const initialCount = links.length;
  
  const filtered = links.filter(l => {
    if (relation) {
      return !(l.sourceId === sourceId && l.targetId === targetId && l.relation === relation);
    }
    return !((l.sourceId === sourceId && l.targetId === targetId) ||
             (l.sourceId === targetId && l.targetId === sourceId));
  });
  
  await saveLinks(filtered);
  const removed = initialCount - filtered.length;
  
  return `Removed ${removed} link(s) between ${sourceId.substr(0, 16)}... and ${targetId.substr(0, 16)}...`;
}

async function handleGetRelated(args: any, persistentMemory: any): Promise<string> {
  const { sourceId, relation } = args;
  
  if (!sourceId) {
    return "Error: sourceId is required";
  }

  const allEntries = await persistentMemory.query({ limit: 10000 });
  const entryMap = new Map(allEntries.map((e: any) => [e.id, e]));
  
  if (!entryMap.has(sourceId)) {
    return `Error: Knowledge entry "${sourceId}" not found`;
  }

  const links = await loadLinks();
  let related = links.filter(l => 
    (l.sourceId === sourceId || l.targetId === sourceId) &&
    (!relation || l.relation === relation)
  );
  
  if (related.length === 0) {
    return `No related knowledge found for ${sourceId.substr(0, 16)}...`;
  }

  const lines: string[] = [];
  lines.push(`Knowledge Graph: ${sourceId.substr(0, 16)}...`);
  lines.push(`Found ${related.length} relationship(s):\n`);
  
  for (const link of related.sort((a, b) => b.strength - a.strength)) {
    const isOutgoing = link.sourceId === sourceId;
    const otherId = isOutgoing ? link.targetId : link.sourceId;
    const otherEntry = entryMap.get(otherId) as { category?: string; content?: string } | undefined;
    const direction = isOutgoing ? "->" : "<-";
    
    if (otherEntry) {
      lines.push(`${direction} ${link.relation} ${direction} [${otherEntry.category ?? "unknown"}] ${(otherEntry.content ?? "").substring(0, 60)}...`);
      lines.push(`   ID: ${otherId.substr(0, 16)}... | Strength: ${link.strength}/10`);
      if (link.description) {
        lines.push(`   Note: ${link.description}`);
      }
      lines.push("");
    }
  }
  
  return lines.join("\n");
}

async function handleGetGraph(args: any, persistentMemory: any): Promise<string> {
  const { sourceId, depth = 2 } = args;
  
  if (!sourceId) {
    return "Error: sourceId is required for graph traversal";
  }

  const allEntries = await persistentMemory.query({ limit: 10000 });
  const entryMap = new Map(allEntries.map((e: any) => [e.id, e]));
  const links = await loadLinks();
  
  if (!entryMap.has(sourceId)) {
    return `Error: Knowledge entry "${sourceId}" not found`;
  }

  const visited = new Set<string>();
  const queue: Array<{ id: string; level: number }> = [{ id: sourceId, level: 0 }];
  const nodes: Array<{ id: string; entry: any; level: number }> = [];
  const edges: Array<{ from: string; to: string; relation: string }> = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    
    if (visited.has(current.id)) continue;
    if (current.level > depth) continue;
    
    visited.add(current.id);
    
    const entry = entryMap.get(current.id);
    if (entry) {
      nodes.push({ id: current.id, entry, level: current.level });
    }
    
    for (const link of links) {
      if (link.sourceId === current.id) {
        edges.push({ from: current.id, to: link.targetId, relation: link.relation });
        if (!visited.has(link.targetId) && current.level < depth) {
          queue.push({ id: link.targetId, level: current.level + 1 });
        }
      }
      if (link.targetId === current.id) {
        edges.push({ from: link.sourceId, to: current.id, relation: link.relation });
        if (!visited.has(link.sourceId) && current.level < depth) {
          queue.push({ id: link.sourceId, level: current.level + 1 });
        }
      }
    }
  }

  const lines: string[] = [];
  lines.push(`Knowledge Graph (depth ${depth}): ${sourceId.substr(0, 16)}...`);
  lines.push(`Nodes: ${nodes.length}, Edges: ${edges.length}\n`);
  
  const byLevel = new Map<number, typeof nodes>();
  for (const node of nodes) {
    const arr = byLevel.get(node.level) || [];
    arr.push(node);
    byLevel.set(node.level, arr);
  }
  
  for (let i = 0; i <= depth; i++) {
    const levelNodes = byLevel.get(i);
    if (levelNodes && levelNodes.length > 0) {
      const label = i === 0 ? "CENTER" : `Level ${i}`;
      lines.push(`\n[${label}]`);
      for (const { entry } of levelNodes) {
        lines.push(` * [${entry.category}] ${entry.content.substring(0, 50)}... (importance: ${entry.importance})`);
      }
    }
  }
  
  lines.push(`\n[RELATIONSHIPS]`);
  for (const edge of edges) {
    const from = nodes.find(n => n.id === edge.from)?.entry;
    const to = nodes.find(n => n.id === edge.to)?.entry;
    if (from && to) {
      lines.push(` ${from.category} --${edge.relation}--> ${to.category}`);
    }
  }
  
  return lines.join("\n");
}
