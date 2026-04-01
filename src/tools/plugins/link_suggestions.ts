/**
 * Smart Link Suggestions Tool
 *
 * Analyzes existing knowledge entries and suggests potential relationships
 * based on tag overlap, content similarity, and temporal proximity.
 */

import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

const MEMORY_FILE = path.join(process.cwd(), "data/memory.jsonl");
const KNOWLEDGE_DIR = path.join(config.SHARED_DIR, "memory", "knowledge");

interface StructuredEntry {
  id: string;
  timestamp: number;
  category: string;
  content: string;
  tags: string[];
  importance: number;
}

interface Suggestion {
  sourceId: string;
  targetId: string;
  reason: string;
  score: number;
  suggestedRelation: string;
}

interface SemanticChunk {
  id: string;
  timestamp: number;
  preview: string;
  type: string;
  importance: number;
  tags: string[];
}

// Cache for loaded entries to avoid repeated disk reads
let entryCache: { entries: StructuredEntry[]; timestamp: number } | null = null;
const CACHE_TTL_MS = 5000; // 5 second cache

async function loadStructuredEntries(): Promise<StructuredEntry[]> {
  // Use cached entries if available and not expired
  if (entryCache && (Date.now() - entryCache.timestamp) < CACHE_TTL_MS) {
    return entryCache.entries;
  }

  const entries: StructuredEntry[] = [];
  try {
    const content = await fs.readFile(MEMORY_FILE, "utf-8");
    for (const line of content.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id && entry.content) entries.push(entry);
      } catch { }
    }
  } catch { }

  // Update cache
  entryCache = { entries, timestamp: Date.now() };
  return entries;
}

async function loadSemanticChunks(): Promise<SemanticChunk[]> {
  const chunks: SemanticChunk[] = [];
  try {
    const indexPath = path.join(KNOWLEDGE_DIR, "index.json");
    const data = await fs.readFile(indexPath, "utf-8");
    const index = JSON.parse(data);
    for (const entry of index.entries || []) {
      if (entry.id) {
        chunks.push({
          id: entry.id,
          timestamp: entry.timestamp || Date.now(),
          preview: entry.preview || "",
          type: entry.type || "unknown",
          importance: entry.importance || 5,
          tags: entry.tags || [],
        });
      }
    }
  } catch { }
  return chunks;
}

// Exported for testing
export function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  const set1 = new Set(tags1.map(t => t.toLowerCase()));
  const set2 = new Set(tags2.map(t => t.toLowerCase()));
  const intersection = [...set1].filter(x => set2.has(x));
  const union = new Set([...set1, ...set2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}

export function calculateContentSimilarity(text1: string, text2: string): number {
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

function suggestRelation(
  tags1: string[],
  tags2: string[],
  category1: string,
  category2: string
): { relation: string; reason: string } {
  // Check for fix patterns
  const fixTags = ["fix", "bug", "resolved", "patch"];
  const hasFix = tags1.some(t => fixTags.includes(t.toLowerCase())) ||
                  tags2.some(t => fixTags.includes(t.toLowerCase())) ||
                  category1 === "fix" || category2 === "fix";
  
  // Check for implementation patterns
  const implTags = ["implement", "create", "build"];
  const hasImpl = tags1.some(t => implTags.some(it => t.toLowerCase().includes(it))) ||
                   tags2.some(t => implTags.some(it => t.toLowerCase().includes(it)));

  if (hasFix) return { relation: "fixes", reason: "One entry appears to fix an issue in the other" };
  if (hasImpl) return { relation: "implements", reason: "One entry appears to implement the other" };
  if (Math.abs(tags1.length - tags2.length) < 2 && tags1.length > 0) {
    return { relation: "relates_to", reason: "Similar tags suggest related concepts" };
  }
  return { relation: "relates_to", reason: "Content similarity detected" };
}

async function findSuggestions(count: number, minScore: number): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  const structured = await loadStructuredEntries();
  
  // Early exit if no entries
  if (structured.length === 0) return [];

  for (let i = 0; i < structured.length; i++) {
    for (let j = i + 1; j < structured.length; j++) {
      const e1 = structured[i];
      const e2 = structured[j];

      const tagScore = calculateTagOverlap(e1.tags || [], e2.tags || []);
      // Skip content similarity calc if tags don't match well
      const contentScore = tagScore > 0.1 ? calculateContentSimilarity(e1.content, e2.content) : 0;
      const temporalScore = calculateTemporalProximity(e1.timestamp, e2.timestamp);

      const totalScore = tagScore * 0.4 + contentScore * 0.4 + temporalScore * 0.2;
      if (totalScore >= minScore) {
        const { relation, reason } = suggestRelation(
          e1.tags || [],
          e2.tags || [],
          e1.category || "unknown",
          e2.category || "unknown"
        );
        suggestions.push({
          sourceId: e1.id,
          targetId: e2.id,
          suggestedRelation: relation,
          score: totalScore,
          reason: `${reason} (tag:${(tagScore * 100).toFixed(0)}%, content:${(contentScore * 100).toFixed(0)}%, temporal:${(temporalScore * 100).toFixed(0)}%)`,
        });
      }
    }
    if (i > 100) break; // Prevent explosion
  }

  return suggestions.sort((a, b) => b.score - a.score).slice(0, count);
}

export const linkSuggestionsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "link_suggestions",
      description: "Find potentially related knowledge entries that should be linked. Analyzes tag overlap, content similarity, and temporal proximity to suggest relationships.",
      parameters: {
        type: "object",
        properties: {
          count: {
            type: "number",
            description: "Maximum number of suggestions to return",
            default: 10,
          },
          min_score: {
            type: "number",
            description: "Minimum similarity score (0-1) for a suggestion",
            default: 0.3,
          },
          source_id: {
            type: "string",
            description: "Optional: only find suggestions for this specific source entry ID",
          },
        },
      },
    },
  },

  execute: async (args: any) => {
    try {
      const count = args.count || 10;
      const minScore = args.min_score || 0.3;
      const sourceId = args.source_id;

      let suggestions = await findSuggestions(count, minScore);
      
      if (sourceId) {
        suggestions = suggestions.filter(s => 
          s.sourceId.includes(sourceId) || s.targetId.includes(sourceId)
        );
      }

      if (suggestions.length === 0) {
        return sourceId 
          ? `No link suggestions found for ${sourceId} with min_score=${minScore}`
          : `No link suggestions found. Try lowering min_score (current: ${minScore}).`;
      }

      return JSON.stringify({
        suggestions,
        summary: {
          count: suggestions.length,
          topScore: suggestions[0]?.score?.toFixed(3),
          instruction: "Use 'knowledge_link' with these source/target/relation values."
        },
      }, null, 2);
    } catch (e: any) {
      return `[ERROR] Failed to generate suggestions: ${e.message}`;
    }
  },
};
