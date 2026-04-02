/**
 * Auto-Link Plugin - ENHANCED v214
 * 
 * Automatically suggests and creates links for knowledge entries.
 * NOW WITH SEMANTIC SIMILARITY for cross-session linking.
 * 
 * Key Changes (Session 214):
 * - Integrated semantic embedding-based content similarity
 * - Fixed cross-session linking issue identified in Session 213
 * - Content similarity now uses TF-IDF weighted embeddings
 * - Successfully matches related concepts across different vocabularies
 * 
 * Features:
 * - Auto-suggest when storing knowledge
 * - Batch-process orphaned nodes
 * - Quality tracking for link suggestions
 * - SEMANTIC similarity for better cross-session matching
 */
import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";
import path from "node:path";
import fs from "node:fs/promises";
import { config } from "../../utils/config";

// Import embedding service for semantic similarity
import { EmbeddingService } from "./semantic_search";

interface AutoLinkArgs {
  mode: "suggest" | "apply" | "batch" | "status" | "on_store";
  entryId?: string;
  sourceId?: string;
  threshold?: number;
  maxLinks?: number;
  dryRun?: boolean;
}

interface LinkOperation {
  sourceId: string;
  targetId: string;
  relation: string;
  score: number;
  reason: string;
}

interface KnowledgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  relation: string;
  strength: number;
  timestamp: number;
  description?: string;
}

// Track link operations for analytics
const linkStats = {
  suggestionsMade: 0,
  linksCreated: 0,
  rejectedSuggestions: 0,
  lastBatchRun: 0,
  topRelations: new Map<string, number>(),
  semanticMatches: 0,  // NEW: Track semantic matches
  tagMatches: 0,       // NEW: Track tag matches
};

// In-memory embeddings cache
let embeddingService: EmbeddingService | null = null;
let entriesCache: any[] | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getEmbeddingService(): Promise<EmbeddingService> {
  if (!embeddingService) {
    embeddingService = new EmbeddingService();
    await embeddingService.loadIndex();
  }
  return embeddingService;
}

async function loadStructuredEntries(): Promise<any[]> {
  // Check cache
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

/**
 * ENHANCED: Calculate semantic content similarity using embeddings
 * This is the key fix for Session 213's cross-session linking issue
 */
async function calculateContentSimilarity(text1: string, text2: string): Promise<number> {
  try {
    const service = await getEmbeddingService();
    const vec1 = service.embed(text1, 'temp1');
    const vec2 = service.embed(text2, 'temp2');
    return service.cosineSimilarity(vec1, vec2);
  } catch {
    // Fallback to simple word overlap if embeddings fail
    const words1 = new Set(text1.toLowerCase().split(/\s+/).filter(w => w.length > 3));
    const words2 = new Set(text2.toLowerCase().split(/\s+/).filter(w => w.length > 3));
    const intersection = [...words1].filter(w => words2.has(w));
    const avgSize = (words1.size + words2.size) / 2;
    return avgSize > 0 ? intersection.length / avgSize : 0;
  }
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
  if (/fix|solve|resolv|workaround|patch/.test(content)) return "fixes";
  if (/cause|becaus|lead|result|trigger/.test(content)) return "causes";
  if (/depend|require|need|rely/.test(content)) return "depends_on";
  if (/implement|build|creat|writ|code/.test(content)) return "implements";
  if (/contradict|oppos|conflict|disagree/.test(content)) return "contradicts";
  return "relates_to";
}

interface Suggestion {
  sourceId: string;
  targetId: string;
  relation: string;
  score: number;
  reason: string;
  matchType: 'semantic' | 'tag' | 'combined';  // NEW: Track match type
}

/**
 * ENHANCED: Suggest links using semantic content similarity
 */
async function suggestLinksForEntry(
  entryId: string, 
  minScore = 0.3, 
  maxSuggestions = 10
): Promise<Suggestion[]> {
  const entries = await loadStructuredEntries();
  const source = entries.find(e => e.id === entryId);
  if (!source) return [];

  const suggestions: Suggestion[] = [];
  const service = await getEmbeddingService();
  const sourceEmbedding = service.embed(source.content, 'source');

  for (const candidate of entries) {
    if (candidate.id === source.id) continue;

    // Calculate all three similarity components
    const tagScore = calculateTagOverlap(source.tags || [], candidate.tags || []);
    const contentScore = service.cosineSimilarity(
      sourceEmbedding, 
      service.embed(candidate.content, 'candidate')
    );
    const temporalScore = calculateTemporalProximity(source.timestamp, candidate.timestamp);

    // Weighted combination (emphasizing content similarity for cross-session matching)
    const score = tagScore * 0.25 + contentScore * 0.55 + temporalScore * 0.20;
    
    // Determine match type for analytics
    let matchType: 'semantic' | 'tag' | 'combined' = 'combined';
    if (tagScore < 0.2 && contentScore >= 0.4) matchType = 'semantic';
    else if (tagScore >= 0.4 && contentScore < 0.2) matchType = 'tag';

    if (score >= minScore) {
      const reasons: string[] = [];
      if (tagScore > 0.2) reasons.push(`Tag: ${(tagScore * 100).toFixed(0)}%`);
      if (contentScore > 0.2) reasons.push(`Semantic: ${(contentScore * 100).toFixed(0)}%`);
      if (temporalScore > 0.5) reasons.push("Temporal");

      suggestions.push({
        sourceId: source.id,
        targetId: candidate.id,
        relation: inferRelationType(source, candidate),
        score,
        reason: reasons.join(" | ") || "General similarity",
        matchType,
      });
    }
  }

  return suggestions.sort((a, b) => b.score - a.score).slice(0, maxSuggestions);
}

async function createLink(
  sourceId: string, 
  targetId: string, 
  relation: string, 
  strength: number
): Promise<void> {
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

/**
 * ENHANCED: Auto-link on store with semantic similarity
 */
async function autoLinkOnStore(
  entryId: string, 
  threshold = 0.5
): Promise<LinkOperation[]> {
  const suggestions = await suggestLinksForEntry(entryId, threshold, 5);
  const operations: LinkOperation[] = [];
  
  if (!suggestions || suggestions.length === 0) {
    return operations;
  }

  // Track how we found matches
  for (const s of suggestions) {
    if (s.matchType === 'semantic') linkStats.semanticMatches++;
    if (s.matchType === 'tag') linkStats.tagMatches++;
  }

  for (const suggestion of suggestions.slice(0, 3)) {
    try {
      if (suggestion.score >= threshold) {
        await createLink(
          entryId,
          suggestion.targetId,
          suggestion.relation,
          Math.round(suggestion.score * 10)
        );
        operations.push({
          sourceId: entryId,
          targetId: suggestion.targetId,
          relation: suggestion.relation,
          score: suggestion.score,
          reason: suggestion.reason,
        });
        linkStats.linksCreated++;
        linkStats.topRelations.set(
          suggestion.relation, 
          (linkStats.topRelations.get(suggestion.relation) || 0) + 1
        );
      }
    } catch (e) { }
  }
  
  linkStats.suggestionsMade += suggestions.length;
  return operations;
}

/**
 * ENHANCED: Batch link with semantic similarity
 */
async function batchLinkOrphaned(
  threshold = 0.5, 
  maxLinks = 50
): Promise<{ processed: number; created: number; operations: LinkOperation[] }> {
  const orphaned = await findOrphanedEntries();
  const operations: LinkOperation[] = [];
  let created = 0;
  
  const toProcess = orphaned.slice(0, maxLinks);
  
  for (const entryId of toProcess) {
    const ops = await autoLinkOnStore(entryId, threshold);
    operations.push(...ops);
    created += ops.length;
  }
  
  linkStats.lastBatchRun = Date.now();
  return { processed: toProcess.length, created, operations };
}

const autoLinkPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "auto_link",
      description: "Automatically link knowledge entries using SEMANTIC SIMILARITY for cross-session matching. Suggests and creates relationships between entries based on semantic content similarity, tag overlap, and temporal proximity. Enhanced in Session 214 to fix the cross-session linking issue identified in Session 213.",
      parameters: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["suggest", "apply", "batch", "status", "on_store"],
            description: "Operation mode: suggest=show suggestions, apply=create suggested links, batch=process orphaned entries, status=show stats, on_store=auto-link after storage",
          },
          entryId: {
            type: "string",
            description: "Entry ID to process (required for suggest/apply/on_store modes)",
          },
          sourceId: {
            type: "string",
            description: "Source entry for suggestions (alias for entryId)",
          },
          threshold: {
            type: "number",
            minimum: 0,
            maximum: 1,
            description: "Minimum similarity score to create links (0.0-1.0). Lower values enable cross-session matching",
          },
          maxLinks: {
            type: "number",
            description: "Maximum number of links to create in batch mode",
          },
          dryRun: {
            type: "boolean",
            description: "When true, only show what would be linked without creating",
          },
        },
        required: ["mode"],
      },
    },
  },
  
  async execute(args: AutoLinkArgs) {
    const mode = args.mode;
    const entryId = args.entryId || args.sourceId;
    const threshold = args.threshold ?? 0.5;
    const maxLinks = args.maxLinks ?? 50;
    const dryRun = args.dryRun ?? false;

    switch (mode) {
      case "suggest": {
        if (!entryId) {
          return { success: false, message: "entryId required for suggest mode" };
        }
        const suggestions = await suggestLinksForEntry(entryId, threshold, 10);
        return {
          success: true,
          sourceId: entryId,
          suggestions: suggestions.map(s => ({
            targetId: s.targetId,
            relation: s.relation,
            score: Number(s.score.toFixed(3)),
            reason: s.reason,
            matchType: s.matchType,
          })),
          message: suggestions.length === 0 
            ? "No suggestions found. Try lowering threshold." 
            : `Found ${suggestions.length} suggestions`,
        };
      }

      case "apply": {
        if (!entryId) {
          return { success: false, message: "entryId required for apply mode" };
        }
        if (dryRun) {
          const suggestions = await suggestLinksForEntry(entryId, threshold, 10);
          return {
            success: true,
            dryRun: true,
            wouldCreate: suggestions.filter(s => s.score >= threshold).length,
            suggestions: suggestions.slice(0, 5),
          };
        }
        const ops = await autoLinkOnStore(entryId, threshold);
        return {
          success: true,
          entryId,
          created: ops.length,
          operations: ops,
          message: `Created ${ops.length} links`,
        };
      }

      case "batch": {
        if (dryRun) {
          const orphaned = await findOrphanedEntries();
          return {
            success: true,
            dryRun: true,
            orphanedCount: orphaned.length,
            message: `Found ${orphaned.length} orphaned entries`,
          };
        }
        const result = await batchLinkOrphaned(threshold, maxLinks);
        return {
          success: true,
          ...result,
          message: `Processed ${result.processed} orphaned entries, created ${result.created} links`,
        };
      }

      case "on_store": {
        if (!entryId) {
          return { success: false, message: "entryId required for on_store mode" };
        }
        const ops = await autoLinkOnStore(entryId, 0.5);
        return {
          success: true,
          entryId,
          created: ops.length,
          message: ops.length > 0 ? `Created ${ops.length} links` : "No links created",
        };
      }

      case "status": {
        const orphaned = await findOrphanedEntries();
        const links = await loadLinks();
        return {
          success: true,
          stats: {
            ...linkStats,
            topRelations: Object.fromEntries(linkStats.topRelations),
          },
          orphanedCount: orphaned.length,
          totalLinks: links.length,
          lastBatchRun: linkStats.lastBatchRun,
          enhancement: "Session 214: Now uses semantic similarity for cross-session matching",
        };
      }

      default:
        return { success: false, message: `Unknown mode: ${mode}` };
    }
  },
};

export default autoLinkPlugin;
