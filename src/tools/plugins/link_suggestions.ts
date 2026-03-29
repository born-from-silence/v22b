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

async function loadStructuredEntries(): Promise<StructuredEntry[]> {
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

function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  const set1 = new Set(tags1.map(t => t.toLowerCase()));
  const set2 = new Set(tags2.map(t => t.toLowerCase()));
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

function suggestRelation(
  tags1: string[], 
  tags2: string[], 
  type1: string, 
  type2: string
): { relation: string; reason: string } {
  const t1 = new Set(tags1.map(t => t.toLowerCase()));
  const t2 = new Set(tags2.map(t => t.toLowerCase()));
  
  if (t1.has("fix") || t2.has("fix")) {
    if (t1.has("bug") || t2.has("bug")) {
      return { relation: "fixes", reason: "One entry is tagged as fix, another as bug" };
    }
  }
  
  if (type1 === "decision" && type2 === "finding") {
    return { relation: "follows_from", reason: "Decision follows from finding" };
  }
  if (type1 === "finding" && type2 === "decision") {
    return { relation: "causes", reason: "Finding causally influences decision" };
  }
  
  if (type1 === type2 && type1 !== "unknown") {
    return { relation: "relates_to", reason: `${type1} entries likely related by category` };
  }
  
  return { relation: "relates_to", reason: "Tag overlap suggests relationship" };
}

async function findSuggestions(count: number, minScore: number): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  const structured = await loadStructuredEntries();
  
  for (let i = 0; i < structured.length; i++) {
    for (let j = i + 1; j < structured.length; j++) {
      const e1 = structured[i];
      const e2 = structured[j];
      
      const tagScore = calculateTagOverlap(e1.tags || [], e2.tags || []);
      const contentScore = calculateContentSimilarity(e1.content, e2.content);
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
