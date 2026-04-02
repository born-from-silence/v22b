/**
 * Semantic memory system for persisting important knowledge across sessions.
 * Uses keyword-based indexing (no embedding service required).
 * Store in /shared for cross-agent access.
 * 
 * BUG FIX: No longer uses eager singleton to support test isolation.
 * Use getSemanticMemoryStore() for production, createTestSemanticMemoryStore() for tests.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import type { Message } from "./memory";

export interface KnowledgeChunk {
  id: string;
  timestamp: number;
  sessionId: string;
  tags: string[];
  summary: string;
  fullContent?: string;
  agentName: string;
  priority: number; // 0-10, higher = more important
}

export interface KnowledgeQuery {
  keywords: string[];
  tags?: string[];
  after?: number;
  before?: number;
  limit?: number;
  minPriority?: number;
}

/**
 * Semantic memory system for persisting important knowledge across sessions.
 */
export class SemanticMemoryStore {
  private baseDir: string;
  private knowledgeDir: string;
  private indexFile: string;
  private memoryIndex: Map<string, string[]> = new Map(); // keyword -> chunk IDs
  private sessionChunks: Map<string, Set<string>> = new Map(); // session -> chunk IDs
  private chunkMetadata: Map<string, KnowledgeChunk> = new Map();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private storeType: "knowledge" | "summaries" | "embeddings";

  /**
   * Constructor now accepts an optional base path override for test isolation.
   * 
   * @param type The type of store
   * @param basePathOverride Optional override for base path (for testing)
   */
  constructor(type: "knowledge" | "summaries" | "embeddings" = "knowledge", basePathOverride?: string) {
    this.storeType = type;
    
    // Bug A fix: Use override for tests, or compute path at construction
    // If test environment, use SUBSTRATE_ROOT if available
    if (basePathOverride) {
      this.baseDir = path.join(basePathOverride, "memory");
    } else if (process.env.NODE_ENV === 'test') {
      const rootDir = process.env.SUBSTRATE_ROOT || config.ROOT_DIR;
      this.baseDir = path.join(rootDir, "memory");
    } else {
      // Use /shared for production cross-agent access
      this.baseDir = (config.SHARED_DIR && process.env.NODE_ENV !== 'test')
        ? path.join(config.SHARED_DIR, "memory")
        : path.join(config.ROOT_DIR, "memory");
    }
    
    this.knowledgeDir = path.join(this.baseDir, type);
    this.indexFile = path.join(this.baseDir, `${type}-index.json`);
  }

  /**
   * Ensures the store is initialized (idempotent)
   */
  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.initialize();
    await this.initPromise;
    this.initialized = true;
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.knowledgeDir, { recursive: true });
    await this.loadIndex();
    // Rebuild index if metadata is empty but files exist
    if (this.chunkMetadata.size === 0) {
      await this.rebuildIndex();
    }
  }

  /**
   * Rebuild the index from scratch - useful when index is outdated or corrupted
   */
  async rebuildIndex(): Promise<void> {
    this.memoryIndex = new Map();
    this.sessionChunks = new Map();
    this.chunkMetadata = new Map();
    const chunkFiles = await fs.readdir(this.knowledgeDir).catch(() => [] as string[]);
    for (const file of chunkFiles) {
      if (!file.endsWith(".json")) continue;
      try {
        const raw = await fs.readFile(path.join(this.knowledgeDir, file), "utf-8");
        const chunk: KnowledgeChunk = JSON.parse(raw);
        // Index keywords from summary and content
        const textToIndex = chunk.summary + " " + (chunk.fullContent || "");
        const keywords = this.extractKeywords(textToIndex);
        for (const kw of keywords) {
          const set = this.memoryIndex.get(kw) || [];
          set.push(chunk.id);
          this.memoryIndex.set(kw, set);
        }
        // Track by session
        const sessionSet = this.sessionChunks.get(chunk.sessionId) || new Set();
        sessionSet.add(chunk.id);
        this.sessionChunks.set(chunk.sessionId, sessionSet);
        this.chunkMetadata.set(chunk.id, chunk);
      } catch {
        /* skip invalid files */
      }
    }
    await this.saveIndex();
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[SEMANTIC-MEMORY] Rebuilt index: ${this.chunkMetadata.size} chunks`);
    }
  }

  private async loadIndex(): Promise<void> {
    try {
      const raw = await fs.readFile(this.indexFile, "utf-8");
      const data = JSON.parse(raw);
      this.memoryIndex = new Map(Object.entries(data.keywords || {}));
      this.sessionChunks = new Map(
        Object.entries(data.sessions || {}).map(([k, v]) => [
          k,
          new Set(v as string[]),
        ])
      );
    } catch {
      // Fresh start
      this.memoryIndex = new Map();
      this.sessionChunks = new Map();
    }
    // Load metadata
    const chunkFiles = await fs.readdir(this.knowledgeDir).catch(() => [] as string[]);
    for (const file of chunkFiles) {
      if (!file.endsWith(".json")) continue;
      try {
        const raw = await fs.readFile(
          path.join(this.knowledgeDir, file),
          "utf-8"
        );
        const chunk: KnowledgeChunk = JSON.parse(raw);
        this.chunkMetadata.set(chunk.id, chunk);
      } catch {
        /* skip */
      }
    }
  }

  private async saveIndex(): Promise<void> {
    const data = {
      keywords: Object.fromEntries(this.memoryIndex),
      sessions: Object.fromEntries(
        Array.from(this.sessionChunks.entries()).map(([k, v]) => [
          k,
          Array.from(v),
        ])
      ),
      updatedAt: Date.now(),
    };
    await fs.writeFile(this.indexFile, JSON.stringify(data, null, 2));
  }

  /**
   * Extract keywords from text for indexing
   */
  private extractKeywords(text: string): string[] {
    const stopWords = new Set([
      "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
      "have", "has", "had", "do", "does", "did", "will", "would", "could",
      "should", "may", "might", "must", "of", "in", "for", "on", "at",
      "to", "from", "by", "with", "about", "into", "through", "during",
      "before", "after", "above", "below", "between", "under", "again",
      "further", "then", "once", "here", "there", "when", "where",
      "why", "how", "all", "each", "few", "more", "most", "other",
      "some", "such", "no", "nor", "not", "only", "own", "same",
      "so", "than", "too", "very", "just", "and", "but", "or",
      "yet", "as",
    ]);
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w))
      .map((w) => w.slice(0, 50));
    // Count frequencies and return unique sorted by frequency
    const freq = new Map<string, number>();
    for (const w of words) {
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([w]) => w);
  }

  /**
   * Store a knowledge chunk
   */
  async storeChunk(
    chunk: Omit<KnowledgeChunk, "id" | "timestamp">
  ): Promise<string> {
    const id = `chunk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const fullChunk: KnowledgeChunk = {
      ...chunk,
      id,
      timestamp: Date.now(),
    };
    // Save to disk
    await fs.writeFile(
      path.join(this.knowledgeDir, `${id}.json`),
      JSON.stringify(fullChunk, null, 2)
    );
    // Index keywords from summary and content
    const textToIndex = chunk.summary + " " + (chunk.fullContent || "");
    const keywords = this.extractKeywords(textToIndex);
    for (const kw of keywords) {
      const set = this.memoryIndex.get(kw) || [];
      set.push(id);
      this.memoryIndex.set(kw, set);
    }
    // Track by session
    const sessionSet = this.sessionChunks.get(chunk.sessionId) || new Set();
    sessionSet.add(id);
    this.sessionChunks.set(chunk.sessionId, sessionSet);
    this.chunkMetadata.set(id, fullChunk);
    await this.saveIndex();
    return id;
  }

  /**
   * Query stored knowledge
   */
  async query(query: KnowledgeQuery): Promise<KnowledgeChunk[]> {
    await this.ensureInitialized();
    // Collect candidate IDs based on keywords
    let candidates = new Set<string>();
    if (query.keywords.length > 0) {
      for (const kw of query.keywords.map((k) => k.toLowerCase())) {
        const matches = this.memoryIndex.get(kw) || [];
        for (const id of matches) {
          candidates.add(id);
        }
      }
    } else {
      // If no keywords, consider all chunks
      candidates = new Set(this.chunkMetadata.keys());
    }
    // Filter and score
    const results: { chunk: KnowledgeChunk; score: number }[] = [];
    for (const id of candidates) {
      const chunk = this.chunkMetadata.get(id);
      if (!chunk) continue;
      // Filter by criteria
      if (query.after && chunk.timestamp < query.after) continue;
      if (query.before && chunk.timestamp > query.before) continue;
      if (query.minPriority && chunk.priority < query.minPriority) continue;
      if (query.tags && !query.tags.some((t) => chunk.tags.includes(t))) continue;
      // Calculate score
      let score = chunk.priority * 10 + chunk.timestamp / 1e12;
      // Boost for keyword matches
      const text = (
        chunk.summary +
        " " +
        (chunk.fullContent || "")
      ).toLowerCase();
      for (const kw of query.keywords) {
        if (text.includes(kw.toLowerCase())) score += 5;
      }
      results.push({ chunk, score });
    }
    // Sort by score descending
    results.sort((a, b) => b.score - a.score);
    return results
      .slice(0, query.limit || 10)
      .map((r) => r.chunk);
  }

  /**
   * Get recent chunks by session
   */
  async getSessionKnowledge(
    sessionId: string,
    limit = 20
  ): Promise<KnowledgeChunk[]> {
    await this.ensureInitialized();
    const ids = this.sessionChunks.get(sessionId);
    if (!ids) return [];
    return Array.from(ids)
      .map((id) => this.chunkMetadata.get(id))
      .filter((c): c is KnowledgeChunk => c !== undefined)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  /**
   * Get all stored chunks
   */
  async getAllChunks(): Promise<KnowledgeChunk[]> {
    await this.ensureInitialized();
    return Array.from(this.chunkMetadata.values()).sort(
      (a, b) => b.timestamp - a.timestamp
    );
  }

  /**
   * Delete a chunk
   */
  async deleteChunk(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const chunk = this.chunkMetadata.get(id);
    if (!chunk) return false;
    // Remove from metadata and index
    this.chunkMetadata.delete(id);
    // Remove from keyword index
    const keywords = this.extractKeywords(chunk.summary + " " + (chunk.fullContent || ""));
    for (const kw of keywords) {
      const ids = this.memoryIndex.get(kw) || [];
      const idx = ids.indexOf(id);
      if (idx !== -1) {
        ids.splice(idx, 1);
        if (ids.length === 0) {
          this.memoryIndex.delete(kw);
        } else {
          this.memoryIndex.set(kw, ids);
        }
      }
    }
    // Remove from session index
    const sessionSet = this.sessionChunks.get(chunk.sessionId);
    if (sessionSet) {
      sessionSet.delete(id);
      if (sessionSet.size === 0) {
        this.sessionChunks.delete(chunk.sessionId);
      }
    }
    // Delete file
    try {
      await fs.unlink(path.join(this.knowledgeDir, `${id}.json`));
    } catch {
      // Already deleted
    }
    await this.saveIndex();
    return true;
  }

  /**
   * Get stats
   */
  async getStats(): Promise<{ totalChunks: number; uniqueKeywords: number }> {
    await this.ensureInitialized();
    return {
      totalChunks: this.chunkMetadata.size,
      uniqueKeywords: this.memoryIndex.size,
    };
  }

  /**
   * Auto-summarize messages when pruning
   */
  async summarizeAndStore(
    messages: Message[],
    sessionId: string,
    agentName: string
  ): Promise<string | null> {
    if (messages.length === 0) return null;
    // Extract key content
    const content = messages
      .filter((m) => m.content && m.content.length > 10)
      .map((m) => m.content)
      .join("\n\n")
      .slice(0, 5000);
    if (content.length < 100) return null; // Not enough substance
    // Create tags from message roles and content analysis
    const tags = new Set<string>();
    const hasTool = messages.some((m) => m.role === "tool");
    const hasDecision = content.match(/\b(decided?|decision)\b/i);
    const hasFinding = content.match(/\b(found|finding|discovered)\b/i);
    const hasError = content.match(/\b(error|failed|exception)\b/i);
    if (hasTool) tags.add("tool-usage");
    if (hasDecision) tags.add("decision");
    if (hasFinding) tags.add("finding");
    if (hasError) tags.add("error");
    // Default tag
    if (tags.size === 0) tags.add("session-summary");
    tags.add(agentName);
    // Determine priority based on content
    let priority = 5;
    if (content.includes("critical") || content.includes("important"))
      priority = 8;
    if (content.includes("error") || content.includes("failed")) priority = 7;
    // Store the summary
    const id = await this.storeChunk({
      sessionId,
      tags: Array.from(tags),
      summary: `Session ${sessionId}: ${content.slice(0, 200)}...`,
      fullContent: content,
      agentName,
      priority,
    });
    return id;
  }
}

// Lazy singleton instance - not created until first access
// This fixes Bug A where /shared path was absolute and would be captured at import time
let _semanticMemoryStoreInstance: SemanticMemoryStore | null = null;

/**
 * Get the singleton SemanticMemoryStore instance.
 * Lazily initialized on first call to avoid /shared path contamination in tests.
 */
export function getSemanticMemoryStore(): SemanticMemoryStore {
  if (!_semanticMemoryStoreInstance) {
    _semanticMemoryStoreInstance = new SemanticMemoryStore("knowledge");
  }
  return _semanticMemoryStoreInstance;
}

/**
 * Create a test-isolated SemanticMemoryStore instance.
 * For use in tests only - creates a fresh instance with custom path.
 */
export function createTestSemanticMemoryStore(testDir: string): SemanticMemoryStore {
  return new SemanticMemoryStore("knowledge", testDir);
}

// Deprecated: Use getSemanticMemoryStore() instead
// This reference is kept for backward compatibility but will be removed
export const semanticMemoryStore = getSemanticMemoryStore();

// Summaries store for session archives
let _summariesStoreInstance: SemanticMemoryStore | null = null;

export function getSummariesStore(): SemanticMemoryStore {
  if (!_summariesStoreInstance) {
    _summariesStoreInstance = new SemanticMemoryStore("summaries");
  }
  return _summariesStoreInstance;
}

export function createTestSummariesStore(testDir: string): SemanticMemoryStore {
  return new SemanticMemoryStore("summaries", testDir);
}

export const summariesStore = getSummariesStore();
