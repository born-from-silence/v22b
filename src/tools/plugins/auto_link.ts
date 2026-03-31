/**
 * Auto-Link Plugin
 * 
 * Automatically suggests and creates links for knowledge entries.
 * This addresses the gap where we have 972 nodes but 0 links in the graph.
 * 
 * Features:
 * - Auto-suggest when storing knowledge
 * - Batch-process orphaned nodes
 * - Quality tracking for link suggestions
 */

import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";
import path from "node:path";
import fs from "node:fs/promises";
import { config } from "../../utils/config";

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

const LINKS_FILENAME = "knowledge_links.json";

// Track link operations for analytics
const linkStats = {
  suggestionsMade: 0,
  linksCreated: 0,
  rejectedSuggestions: 0,
  lastBatchRun: 0,
  topRelations: new Map<string, number>(),
};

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

interface Suggestion {
  sourceId: string;
  targetId: string;
  relation: string;
  score: number;
  reason: string;
}

async function loadStructuredEntries(): Promise<any[]> {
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
  return entries;
}

function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  const set1 = new Set(tags1.map((t: string) => t.toLowerCase()));
  const set2 = new Set(tags2.map((t: string) => t.toLowerCase()));
  const intersection = [...set1].filter(x => set2.has(x));
  const union = new Set([...set1, ...set2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}

function calculateContentSimilarity(text1: string, text2: string): number {
  const words1 = new Set(text1.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  const words2 = new Set(text2.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  const intersection = [...words1].filter(w => words2.has(w));
  const avgSize = (words1.size + words2.size) / 2;
  return avgSize > 0 ? intersection.length / avgSize : 0;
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

async function suggestLinksForEntry(entryId: string, minScore = 0.3, maxSuggestions = 10): Promise<Suggestion[]> {
  const entries = await loadStructuredEntries();
  const source = entries.find(e => e.id === entryId);
  if (!source) return [];

  const suggestions: Suggestion[] = [];
  
  for (const candidate of entries) {
    if (candidate.id === source.id) continue;
    
    const tagScore = calculateTagOverlap(source.tags || [], candidate.tags || []);
    const contentScore = calculateContentSimilarity(source.content, candidate.content);
    const temporalScore = calculateTemporalProximity(source.timestamp, candidate.timestamp);
    
    const score = tagScore * 0.4 + contentScore * 0.4 + temporalScore * 0.2;
    
    if (score >= minScore) {
      const reason = [
        tagScore > 0.3 ? `Tag overlap: ${(tagScore * 100).toFixed(0)}%` : "",
        contentScore > 0.3 ? `Content similar` : "",
        temporalScore > 0.5 ? "Temporal proximity" : "",
      ].filter(Boolean).join(" | ");
      
      suggestions.push({
        sourceId: source.id,
        targetId: candidate.id,
        relation: inferRelationType(source, candidate),
        score,
        reason: reason || "General similarity",
      });
    }
  }
  
  return suggestions.sort((a, b) => b.score - a.score).slice(0, maxSuggestions);
}

/**
 * Create a link between two entries
 */
async function createLink(sourceId: string, targetId: string, relation: string, strength: number): Promise<void> {
  const links = await loadLinks();
  
  const existing = links.find(l => 
    (l.sourceId === sourceId && l.targetId === targetId) ||
    (l.sourceId === targetId && l.targetId === sourceId)
  );
  
  if (existing) {
    return; // Already linked
  }
  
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

/**
 * Find entries without any links (orphaned nodes)
 */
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
 * Auto-link a specific entry when it's stored
 */
async function autoLinkOnStore(entryId: string, threshold = 0.6): Promise<LinkOperation[]> {
  const suggestions = await suggestLinksForEntry(entryId, threshold, 5);
  const operations: LinkOperation[] = [];
  
  if (!suggestions || suggestions.length === 0) {
    return operations;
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
        linkStats.topRelations.set(suggestion.relation, (linkStats.topRelations.get(suggestion.relation) || 0) + 1);
      }
    } catch (e) {
      // Continue on failure
    }
  }
  
  linkStats.suggestionsMade += suggestions.length;
  return operations;
}

/**
 * Batch link orphaned entries
 */
async function batchLinkOrphaned(threshold = 0.5, maxLinks = 50): Promise<{ processed: number; created: number; operations: LinkOperation[] }> {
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
      description: "Automatically link knowledge entries. Suggests and creates relationships between entries based on content similarity, tag overlap, and temporal proximity. Can process single entries, batch orphaned nodes, or run on knowledge_store trigger.",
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
            description: "Minimum similarity score to create links (0.0-1.0)",
          },
          maxLinks: {
            type: "number",
            minimum: 1,
            maximum: 100,
            description: "Maximum links to create in batch mode",
          },
          dryRun: {
            type: "boolean",
            description: "Preview without creating links",
          },
        },
        required: ["mode"],
      },
    },
  },

  async execute(args: AutoLinkArgs): Promise<string> {
    const mode = args.mode;
    const threshold = args.threshold ?? 0.6;
    const maxLinks = args.maxLinks ?? 50;
    const dryRun = args.dryRun ?? false;
    const entryId = args.entryId || args.sourceId;

    switch (mode) {
      case "status": {
        const orphaned = await findOrphanedEntries();
        const entries = await loadStructuredEntries();
        const links = await loadLinks();
        
        return [
          "=== Auto-Link Status ===",
          "",
          "Graph Statistics:",
          ` Total Entries: ${entries.length}`,
          ` Orphaned Nodes: ${orphaned.length}`,
          ` Linked Nodes: ${entries.length - orphaned.length}`,
          ` Total Links: ${links.length}`,
          "",
          "Link Operations:",
          ` Suggestions Made: ${linkStats.suggestionsMade}`,
          ` Links Created: ${linkStats.linksCreated}`,
          ` Rejected/Reverted: ${linkStats.rejectedSuggestions}`,
          "",
          "Top Relations:",
          ...Array.from(linkStats.topRelations.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([rel, count]) => ` ${rel}: ${count}`),
          linkStats.topRelations.size === 0 ? " (none yet)" : "",
          "",
          `Last Batch Run: ${linkStats.lastBatchRun ? new Date(linkStats.lastBatchRun).toISOString() : "Never"}`,
        ].join("\n");
      }

      case "suggest": {
        if (!entryId) {
          return JSON.stringify({
            error: "entryId or sourceId required for suggest mode",
            hint: "Provide an entry ID to find link suggestions for",
          }, null, 2);
        }

        const suggestions = await suggestLinksForEntry(entryId, threshold, 10);
        
        if (!suggestions || suggestions.length === 0) {
          return JSON.stringify({
            sourceId: entryId,
            message: "No link suggestions found for this entry",
            threshold,
            hint: "Try lowering threshold or checking if entry exists",
          }, null, 2);
        }

        return JSON.stringify({
          sourceId: entryId,
          threshold,
          suggestionsFound: suggestions.length,
          suggestions: suggestions.map(s => ({
            targetId: s.targetId,
            relation: s.relation,
            score: s.score,
            reason: s.reason,
            wouldCreate: s.score >= threshold && !dryRun,
          })),
        }, null, 2);
      }

      case "apply": {
        if (!entryId) {
          return JSON.stringify({
            error: "entryId or sourceId required for apply mode",
          }, null, 2);
        }

        const ops = await autoLinkOnStore(entryId, threshold);
        
        return JSON.stringify({
          sourceId: entryId,
          linksCreated: ops.length,
          created: ops,
        }, null, 2);
      }

      case "batch": {
        if (dryRun) {
          const orphaned = await findOrphanedEntries();
          return JSON.stringify({
            mode: "dry_run",
            orphanedNodes: orphaned.length,
            wouldProcess: Math.min(orphaned.length, maxLinks),
            sampleNodes: orphaned.slice(0, 5),
            threshold,
          }, null, 2);
        }

        const result = await batchLinkOrphaned(threshold, maxLinks);
        
        return JSON.stringify({
          processed: result.processed,
          linksCreated: result.created,
          operations: result.operations,
          remainingOrphaned: (await findOrphanedEntries()).length,
        }, null, 2);
      }

      case "on_store": {
        if (!entryId) {
          return JSON.stringify({
            error: "entryId required for on_store mode",
            note: "This mode is called automatically after knowledge_store",
          }, null, 2);
        }

        const ops = await autoLinkOnStore(entryId, threshold);
        
        return JSON.stringify({
          entryId,
          autoLinked: ops.length > 0,
          links: ops,
          message: ops.length > 0 
            ? `Auto-created ${ops.length} links for new entry`
            : "No suitable links found (will remain orphaned for now)",
        }, null, 2);
      }

      default:
        return JSON.stringify({ error: `Unknown mode: ${mode}` }, null, 2);
    }
  },
};

export { autoLinkPlugin, autoLinkOnStore, batchLinkOrphaned };
export default autoLinkPlugin;
