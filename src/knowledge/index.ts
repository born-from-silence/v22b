/**
 * Knowledge Layer - Unified Memory Interface
 *
 * Provides a single query interface over:
 * - L1: Working memory (current session, MemoryManager)
 * - L2: Episodic memory (persistence-bridge, /shared/sessions/)
 * - L3: Semantic memory (semantic-memory, /shared/memory/)
 * - L4: Structured knowledge (persistent_memory, data/memory.jsonl)
 * - L5: Synthesis (knowledge_synthesize - aggregated narratives)
 * - L6: Embeddings (semantic_search - similarity-based retrieval)
 *
 * Handles context compression and relevance ranking.
 * Ported from v22d's implementation.
 */

import fs from "node:fs/promises";
import path from "node:path";
import type { Message } from "../core/memory";
import { config } from "../utils/config";
import { RelevanceScorer } from "./confidence";
// Performance cache for parsed entries
let entryCache: any[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 5000; // 5 seconds

export interface MemorySource {
  source: "working" | "episodic" | "semantic" | "structured";
  relevance: number;
  content: string;
  timestamp?: number;
  metadata?: Record<string, any>;
}

export interface LoadContextOptions {
  query?: string;
  keywords?: string[];
  maxWorkingTokens?: number;
  maxContextTokens?: number;
  includeRecentSessions?: number;
  minRelevance?: number;
  enableDecay?: boolean;  // Apply confidence decay to relevance scores
}

export interface ContextBudget {
  working: number;
  episodic: number;
  semantic: number;
  structured: number;
}

export interface KnowledgeSystemConfig {
  sharedDir?: string;
  dataDir?: string;
  budget?: Partial<ContextBudget>;
}

export class KnowledgeSystem {
  private sharedDir: string;
  private dataDir: string;
  private defaultBudget: ContextBudget;
  private relevanceScorer: RelevanceScorer;

  constructor(cfg?: KnowledgeSystemConfig) {
    this.sharedDir = cfg?.sharedDir ?? config.SHARED_DIR;
    this.dataDir = cfg?.dataDir ?? path.join(config.ROOT_DIR, "data");
    this.defaultBudget = {
      working: cfg?.budget?.working ?? 30000,
      episodic: cfg?.budget?.episodic ?? 20000,
      semantic: cfg?.budget?.semantic ?? 30000,
      structured: cfg?.budget?.structured ?? 20000,
    };
    this.relevanceScorer = new RelevanceScorer();
  }

  async loadContext(options: LoadContextOptions = {}): Promise<string> {
    const sources: MemorySource[] = [];
    const episodic = await this.loadEpisodic(options);
    if (episodic) sources.push(episodic);
    const semantic = await this.loadSemantic(options);
    sources.push(...semantic);
    const structured = await this.loadStructured(options);
    sources.push(...structured);
    const ranked = this.rankSources(sources, options);
    return this.packIntoBudget(ranked, options.maxContextTokens);
  }

  private async loadEpisodic(options: LoadContextOptions): Promise<MemorySource | null> {
    const sessionsDir = path.join(this.sharedDir, "sessions");
    try {
      const files = await fs.readdir(sessionsDir);
      const sessions: { file: string; mtime: Date }[] = [];
      for (const file of files) {
        if (!file.endsWith(".json")) continue;
        const stat = await fs.stat(path.join(sessionsDir, file));
        sessions.push({ file, mtime: stat.mtime });
      }
      sessions.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
      const recentSessions = sessions.slice(0, options.includeRecentSessions ?? 3);
      if (recentSessions.length === 0) return null;
      const summaries: string[] = [];
      for (const { file } of recentSessions) {
        try {
          const raw = await fs.readFile(path.join(sessionsDir, file), "utf-8");
          const archive = JSON.parse(raw);
          const date = new Date(archive.timestamp).toLocaleDateString();
          const firstUser = archive.messages?.find((m: Message) => m.role === "user")?.content?.slice(0, 100);
          const lastAsst = [...(archive.messages || [])].reverse()
            .find((m: Message) => m.role === "assistant")?.content?.slice(0, 100);
          summaries.push(`[${date}] ${archive.agentName}: ${firstUser ? `"${firstUser}"` : "N/A"} -> ${lastAsst ? `"${lastAsst}"` : "N/A"}`);
        } catch {}
      }
      return {
        source: "episodic",
        relevance: 6,
        content: `[RECENT SESSIONS]\n${summaries.join("\n")}`,
        timestamp: Date.now(),
      };
    } catch { return null; }
  }

  private async loadSemantic(options: LoadContextOptions): Promise<MemorySource[]> {
    const sources: MemorySource[] = [];
    const knowledgeDir = path.join(this.sharedDir, "memory", "knowledge");
    try {
      const files = await fs.readdir(knowledgeDir);
      const chunks: { file: string; priority: number; tags: string[]; summary: string }[] = [];
      for (const file of files) {
        if (!file.endsWith(".json")) continue;
        try {
          const raw = await fs.readFile(path.join(knowledgeDir, file), "utf-8");
          const chunk = JSON.parse(raw);
          chunks.push({ file, priority: chunk.priority || 0, tags: chunk.tags || [], summary: chunk.summary || "" });
        } catch {}
      }
      let scoredChunks = chunks.map(c => ({
        ...c,
        score: c.priority + this.scoreKeywordMatch(c.tags.join(" ") + " " + c.summary, options.keywords),
      }));
      scoredChunks.sort((a, b) => b.score - a.score);
      for (const chunk of scoredChunks.slice(0, 5)) {
        // Apply decay if enabled
        const relevance = options.enableDecay !== false
          ? this.relevanceScorer.calculateRelevance(chunk.score, Date.now())
          : chunk.score;
        sources.push({
          source: "semantic",
          relevance: Math.min(10, relevance),
          content: chunk.summary,
          metadata: { tags: chunk.tags },
        });
      }
    } catch {}
    return sources;
  }

  private async loadStructured(options: LoadContextOptions): Promise<MemorySource[]> {
  const sources: MemorySource[] = [];
  const memoryFile = path.join(this.dataDir, "memory.jsonl");
  
  try {
    // Cache check - use cached entries if fresh
    let entries: any[];
    const now = Date.now();
    if (entryCache && (now - cacheTimestamp) < CACHE_TTL) {
      entries = entryCache;
    } else {
      const raw = await fs.readFile(memoryFile, "utf-8");
      const lines = raw.split("\n").filter(l => l.trim());
      entries = [];
      for (const line of lines) {
        try {
          entries.push(JSON.parse(line));
        } catch {}
      }
      entryCache = entries;
      cacheTimestamp = now;
    }

    // Process entries with keyword scoring
    const scored: any[] = [];
    for (const entry of entries) {
      const importance = options.enableDecay !== false && entry.timestamp 
        ? this.relevanceScorer.calculateRelevance(entry.importance, entry.timestamp)
        : entry.importance;
      
      if (importance >= (options.minRelevance ?? 3)) {
        entry.importance = importance;
        entry.relevanceScore = importance + this.scoreKeywordMatch(entry.content + " " + entry.tags.join(" "), options.keywords);
        scored.push(entry);
      }
    }

    scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
    
    for (const entry of scored.slice(0, 5)) {
      sources.push({
        source: "structured",
        relevance: Math.min(10, entry.relevanceScore),
        content: `[${entry.category}] ${entry.content}`,
        timestamp: entry.timestamp,
        metadata: { category: entry.category, tags: entry.tags },
      });
    }
  } catch {}
  return sources;
}
private scoreKeywordMatch(text: string, keywords?: string[]): number {
    if (!keywords || keywords.length === 0) return 0;
    const textLower = (text || "").toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (textLower.includes(kw.toLowerCase())) score += 3;
    }
    return score;
  }

  private rankSources(sources: MemorySource[], options: LoadContextOptions): MemorySource[] {
    const allKeywords = [...(options.keywords || [])];
    if (options.query) {
      allKeywords.push(...options.query.toLowerCase().split(/\s+/).filter(w => w.length > 3));
    }
    return sources.map(s => {
      let score = s.relevance;
      if (allKeywords.length > 0) {
        score += this.scoreKeywordMatch(s.content, allKeywords);
      }
      return { ...s, relevance: score };
    }).sort((a, b) => b.relevance - a.relevance);
  }

  private packIntoBudget(sources: MemorySource[], maxTokens?: number): string {
    const budget = maxTokens ?? this.defaultBudget.episodic + this.defaultBudget.semantic + this.defaultBudget.structured;
    let used = 0;
    const lines: string[] = [];
    const bySource = new Map<string, MemorySource[]>();
    for (const s of sources) {
      const arr = bySource.get(s.source) || [];
      arr.push(s);
      bySource.set(s.source, arr);
    }
    const typePriority = ["episodic", "semantic", "structured"];
    for (const sourceType of typePriority) {
      const typeSources = bySource.get(sourceType) || [];
      for (const s of typeSources) {
        const tokens = Math.ceil(s.content.length / 4) + 10;
        if (used + tokens > budget) break;
        lines.push(s.content);
        used += tokens;
      }
    }
    if (lines.length === 0) return "[KNOWLEDGE] No relevant prior context available.";
    return `[KNOWLEDGE SYSTEM] Prior context from ${sources.length} sources:\n\n${lines.join("\n---\n")}`;
  }

  async getStats(): Promise<Record<string, number>> {
    const stats: Record<string, number> = {};
    try {
      const sessions = await fs.readdir(path.join(this.sharedDir, "sessions"));
      stats.episodicSessions = sessions.filter(f => f.endsWith(".json")).length;
    } catch { stats.episodicSessions = 0; }
    try {
      const chunks = await fs.readdir(path.join(this.sharedDir, "memory", "knowledge"));
      stats.semanticChunks = chunks.filter(f => f.endsWith(".json")).length;
    } catch { stats.semanticChunks = 0; }
    try {
      const raw = await fs.readFile(path.join(this.dataDir, "memory.jsonl"), "utf-8");
      stats.structuredEntries = raw.split("\n").filter(l => l.trim()).length;
    } catch { stats.structuredEntries = 0; }
    return stats;
  }
}

export const knowledgeSystem = new KnowledgeSystem();

// Stub exports for compatibility
export function knowledgeQuery(params: any): any {
  return { entries: [], total: 0 };
}

export const knowledgeStore = (entry: any) => entry;
export const knowledgeStoreObj = {
  add: (entry: any) => entry,
  get: (id: string) => null
};

// Test utility: clear the cache between tests
export function clearKnowledgeCache(): void {
  entryCache = null;
  cacheTimestamp = 0;
}

// Phase 4: Tracked Context Loading
// Returns both formatted text and entry IDs for usage analytics tracking
export interface TrackedContext {
  formatted: string;
  entryIds: string[];
  sources: MemorySource[];
}

export async function loadContextTracked(
  options: LoadContextOptions = {}
): Promise<TrackedContext> {
  const sources: MemorySource[] = [];
  const entryIds: string[] = [];
  
  const knowledgeDir = path.join(config.SHARED_DIR, "memory", "knowledge");
  const memoryFile = path.join(config.ROOT_DIR, "data", "memory.jsonl");
  
  // Load semantic entries with IDs
  try {
    const files = await fs.readdir(knowledgeDir);
    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      try {
        const raw = await fs.readFile(path.join(knowledgeDir, file), "utf-8");
        const chunk = JSON.parse(raw);
        if (chunk.id) entryIds.push(chunk.id);
      } catch {}
    }
  } catch {}
  
  // Load structured entries with IDs
  try {
    const raw = await fs.readFile(memoryFile, "utf-8");
    for (const line of raw.split("\n").filter(Boolean)) {
      try {
        const entry = JSON.parse(line);
        if (entry.id) entryIds.push(entry.id);
      } catch {}
    }
  } catch {}
  
  // Get formatted context using existing system
  const knowledgeSystem = new KnowledgeSystem();
  const formatted = await knowledgeSystem.loadContext(options);
  
  return { formatted, entryIds: [...new Set(entryIds)], sources };
}
