/**
 * Auto-Link Plugin - ENHANCED v214
 * 
 * Semantic similarity-based automatic linking for knowledge entries.
 * Returns string output for compatibility.
 */
import type { ToolPlugin } from "../manager";
import path from "node:path";
import fs from "node:fs/promises";
import { config } from "../../utils/config";
import { EmbeddingService } from "./semantic_search";

interface AutoLinkArgs {
  mode: "suggest" | "apply" | "batch" | "status" | "on_store";
  entryId?: string;
  sourceId?: string;
  threshold?: number;
  maxLinks?: number;
  dryRun?: boolean;
}

interface KnowledgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  relation: string;
  strength: number;
  timestamp: number;
}

let embeddingService: EmbeddingService | null = null;
let entriesCache: any[] | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL = 5 * 60 * 1000;

const linkStats = {
  suggestionsMade: 0,
  linksCreated: 0,
  semanticMatches: 0,
  tagMatches: 0,
  lastBatchRun: 0,
  topRelations: new Map<string, number>(),
};

async function getEmbeddingService(): Promise<EmbeddingService> {
  if (!embeddingService) {
    embeddingService = new EmbeddingService();
    await embeddingService.loadIndex();
  }
  return embeddingService;
}

async function loadStructuredEntries(): Promise<any[]> {
  const now = Date.now();
  if (entriesCache && (now - cacheTimestamp) < CACHE_TTL) {
    return entriesCache;
  }
  
  const entries: any[] = [];
  try {
    const filePath = path.join(process.cwd(), "data/memory.jsonl");
    const content = await fs.readFile(filePath, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id && entry.content) entries.push(entry);
      } catch { }
    }
  } catch { }
  
  entriesCache = entries;
  cacheTimestamp = now;
  return entries;
}

async function loadLinks(): Promise<KnowledgeLink[]> {
  const linksPath = path.join(config.ROOT_DIR, "data", "knowledge_links.json");
  try {
    const raw = await fs.readFile(linksPath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function saveLinks(links: KnowledgeLink[]): Promise<void> {
  const linksPath = path.join(config.ROOT_DIR, "data", "knowledge_links.json");
  const dataDir = path.join(config.ROOT_DIR, "data");
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(linksPath, JSON.stringify(links, null, 2));
}

function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  const set1 = new Set(tags1.map((t: string) => t.toLowerCase()));
  const set2 = new Set(tags2.map((t: string) => t.toLowerCase()));
  const intersection = [...set1].filter(x => set2.has(x));
  const union = new Set([...set1, ...set2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}

function calculateTemporalProximity(t1: number, t2: number): number {
  const dayDiff = Math.abs(t1 - t2) / (1000 * 60 * 60 * 24);
  if (dayDiff < 1) return 1;
  if (dayDiff < 7) return 0.7;
  if (dayDiff < 30) return 0.4;
  return 0.1 / dayDiff;
}

function inferRelationType(source: any, target: any): string {
  const content = (source.content + " " + target.content).toLowerCase();
  if (/fix|solve|resolv/.test(content)) return "fixes";
  if (/cause|becaus|lead/.test(content)) return "causes";
  if (/depend|require|need/.test(content)) return "depends_on";
  if (/implement|build|creat/.test(content)) return "implements";
  if (/contradict|oppos|conflict/.test(content)) return "contradicts";
  return "relates_to";
}

async function suggestLinksForEntry(entryId: string, minScore = 0.3, maxSuggestions = 10): Promise<any[]> {
  const entries = await loadStructuredEntries();
  const source = entries.find(e => e.id === entryId);
  if (!source) return [];

  const suggestions: any[] = [];
  const service = await getEmbeddingService();
  const sourceEmbedding = service.embed(source.content, 'source');

  for (const candidate of entries) {
    if (candidate.id === source.id) continue;

    const tagScore = calculateTagOverlap(source.tags || [], candidate.tags || []);
    const contentScore = service.cosineSimilarity(
      sourceEmbedding, 
      service.embed(candidate.content, 'candidate')
    );
    const temporalScore = calculateTemporalProximity(source.timestamp, candidate.timestamp);
    const score = tagScore * 0.25 + contentScore * 0.55 + temporalScore * 0.20;

    if (score >= minScore) {
      const reasons: string[] = [];
      if (tagScore > 0.2) reasons.push(`Tag: ${(tagScore * 100).toFixed(0)}%`);
      if (contentScore > 0.2) reasons.push(`Semantic: ${(contentScore * 100).toFixed(0)}%`);
      if (temporalScore > 0.5) reasons.push("Temporal");

      suggestions.push({
        targetId: candidate.id,
        relation: inferRelationType(source, candidate),
        score: Number(score.toFixed(3)),
        reason: reasons.join(" | ") || "General similarity",
      });
    }
  }

  return suggestions.sort((a, b) => b.score - a.score).slice(0, maxSuggestions);
}

async function createLink(sourceId: string, targetId: string, relation: string, strength: number): Promise<void> {
  const links = await loadLinks();
  const existing = links.find(l => 
    (l.sourceId === sourceId && l.targetId === targetId) ||
    (l.sourceId === targetId && l.targetId === sourceId)
  );
  
  if (existing) return;

  const link: KnowledgeLink = {
    id: `${sourceId}_${targetId}_${Date.now()}`,
    sourceId,
    targetId,
    relation,
    strength,
    timestamp: Date.now(),
  };
  links.push(link);
  await saveLinks(links);
}

async function findOrphanedEntries(): Promise<string[]> {
  const entries = await loadStructuredEntries();
  const links = await loadLinks();
  const linkedIds = new Set<string>();
  
  for (const link of links) {
    linkedIds.add(link.sourceId);
    linkedIds.add(link.targetId);
  }
  
  return entries.filter(e => !linkedIds.has(e.id)).map(e => e.id);
}

async function autoLinkOnStore(entryId: string, threshold = 0.5): Promise<number> {
  const suggestions = await suggestLinksForEntry(entryId, threshold, 5);
  let created = 0;
  
  for (const suggestion of suggestions.slice(0, 3)) {
    if (suggestion.score >= threshold) {
      await createLink(entryId, suggestion.targetId, suggestion.relation, Math.round(suggestion.score * 10));
      created++;
      linkStats.linksCreated++;
    }
  }
  
  linkStats.suggestionsMade += suggestions.length;
  return created;
}

const autoLinkPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "auto_link",
      description: "Automatically link knowledge entries using SEMANTIC SIMILARITY. Enhanced in Session 214 to fix cross-session linking.",
      parameters: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["suggest", "apply", "batch", "status", "on_store"],
            description: "Operation mode",
          },
          entryId: { type: "string" },
          sourceId: { type: "string" },
          threshold: { type: "number", minimum: 0, maximum: 1 },
          maxLinks: { type: "number" },
          dryRun: { type: "boolean" },
        },
        required: ["mode"],
      },
    },
  },
  
  async execute(args: AutoLinkArgs): Promise<string> {
    const mode = args.mode;
    const entryId = args.entryId || args.sourceId;
    const threshold = args.threshold ?? 0.5;
    const maxLinks = args.maxLinks ?? 50;
    const dryRun = args.dryRun ?? false;

    try {
      switch (mode) {
        case "suggest": {
          if (!entryId) return "Error: entryId required for suggest mode";
          const suggestions = await suggestLinksForEntry(entryId, threshold, 10);
          if (suggestions.length === 0) return "No suggestions found";
          return `Found ${suggestions.length} suggestions for ${entryId}:\n` + 
            suggestions.map(s => `- ${s.targetId} (${s.relation}): ${s.score} - ${s.reason}`).join("\n");
        }

        case "apply": {
          if (!entryId) return "Error: entryId required for apply mode";
          if (dryRun) {
            const suggestions = await suggestLinksForEntry(entryId, threshold, 10);
            const wouldCreate = suggestions.filter(s => s.score >= threshold).length;
            return `Dry run: Would create ${wouldCreate} links for ${entryId}`;
          }
          const created = await autoLinkOnStore(entryId, threshold);
          return `Created ${created} links for ${entryId}`;
        }

        case "batch": {
          if (dryRun) {
            const orphaned = await findOrphanedEntries();
            return `Dry run: Found ${orphaned.length} orphaned entries`;
          }
          const orphaned = await findOrphanedEntries();
          const toProcess = orphaned.slice(0, maxLinks);
          let totalCreated = 0;
          for (const id of toProcess) {
            totalCreated += await autoLinkOnStore(id, threshold);
          }
          linkStats.lastBatchRun = Date.now();
          return `Processed ${toProcess.length} orphaned entries, created ${totalCreated} links`;
        }

        case "on_store": {
          if (!entryId) return "Error: entryId required for on_store mode";
          const created = await autoLinkOnStore(entryId, 0.5);
          return created > 0 ? `Created ${created} links for ${entryId}` : "No links created";
        }

        case "status": {
          const orphaned = await findOrphanedEntries();
          const links = await loadLinks();
          return `=== Auto-Link Status ===\n` +
            `Orphaned Nodes: ${orphaned.length}\n` +
            `Total Links: ${links.length}\n` +
            `Links Created: ${linkStats.linksCreated}\n` +
            `Suggestions Made: ${linkStats.suggestionsMade}\n` +
            `Enhancement: Session 214 - Semantic similarity (55%) > Tags (25%) > Temporal (20%)`;
        }

        default:
          return `Error: Unknown mode: ${mode}`;
      }
    } catch (e: any) {
      return `Error: ${e.message}`;
    }
  },
};

export default autoLinkPlugin;
