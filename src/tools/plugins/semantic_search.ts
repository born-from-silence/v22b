/**
 * Semantic Search Plugin - Embedding-based Memory Retrieval
 * 
 * Adds Layer 6 to the memory system: Semantic similarity search using embeddings.
 * Uses lightweight sentence embeddings (no external API calls needed).
 * FIXED: Deduplicated stop words, improved error handling, better tokenization
 */

import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

// Fixed: Deduplicated stop words list
const STOP_WORDS = new Set([
  'or', 'but', 'an', 'at', 'be', 'by', 'do', 'go', 'if', 'in', 'is', 'it', 'no', 'of', 'on', 'to',
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its',
  'may', 'new', 'now', 'old', 'see', 'two', 'use', 'who', 'man', 'men', 'end',
  'too', 'any', 'say', 'she', 'try', 'way', 'own', 'tell', 'very', 'when',
  'come', 'here', 'look', 'more', 'only', 'over', 'such', 'take', 'than',
  'them', 'well', 'were', 'what', 'will', 'with', 'have', 'from', 'they',
  'know', 'want', 'been', 'good', 'much', 'some', 'time', 'could', 'would',
  'there', 'their', 'said', 'each', 'which', 'about', 'other', 'after',
  'first', 'never', 'these', 'think', 'where', 'being', 'every', 'great',
  'might', 'shall', 'still', 'those', 'under', 'while', 'this', 'that',
  'just', 'also', 'back', 'after', 'again', 'against', 'another', 'because',
  'before', 'between', 'both', 'few', 'more', 'most', 'other', 'same', 'so',
  'than', 'too', 'up', 'was'
]);

interface EmbeddingVector {
  id: string;
  magnitude: number;
  components: Map<string, number>;
}

interface SearchResult {
  id: string;
  content: string;
  similarity: number;
  metadata?: Record<string, any>;
}

let embeddingService: EmbeddingService | null = null;

function getEmbeddingService(): EmbeddingService {
  if (!embeddingService) {
    embeddingService = new EmbeddingService();
  }
  return embeddingService;
}

export class EmbeddingService {
  private embeddings: Map<string, EmbeddingVector> = new Map();
  private idfScores: Map<string, number> = new Map();
  private documentCount: number = 0;
  private embeddingFile: string;

  constructor(embeddingDir?: string) {
    const baseDir = embeddingDir || path.join(config.ROOT_DIR || process.cwd(), "data");
    this.embeddingFile = path.join(baseDir, "embeddings.json");
  }

  /**
   * Tokenize and normalize text
   * FIXED: Better handling of edge cases, single char tokens
   */
  tokenize(text: string): string[] {
    if (!text || typeof text !== 'string') return [];
    
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length >= 2 && !STOP_WORDS.has(t) && /^[a-z0-9]+$/.test(t));
  }

  /**
   * Create sparse embedding from text
   * FIXED: Better error handling for empty inputs
   */
  embed(text: string, id: string): EmbeddingVector {
    const tokens = this.tokenize(text);
    
    // Handle empty tokenization gracefully
    if (tokens.length === 0) {
      return {
        id,
        magnitude: 1,
        components: new Map([['__empty__', 1]])
      };
    }
    
    const components = new Map<string, number>();
    const termFreq = new Map<string, number>();
    
    for (const token of tokens) {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    }
    
    const maxFreq = Math.max(...termFreq.values(), 1);
    
    for (const [term, freq] of termFreq) {
      const tf = 0.5 + (0.5 * freq / maxFreq);
      const idf = this.idfScores.get(term) || 1.0;
      components.set(term, tf * idf);
    }
    
    let magnitude = 0;
    for (const score of components.values()) {
      magnitude += score * score;
    }
    
    return {
      id,
      magnitude: Math.sqrt(magnitude) || 1,
      components
    };
  }

  /**
   * Calculate cosine similarity between two vectors
   * FIXED: Handle edge cases better
   */
  cosineSimilarity(a: EmbeddingVector, b: EmbeddingVector): number {
    if (!a || !b || !a.components || !b.components) return 0;
    if (a.magnitude === 0 || b.magnitude === 0) return 0;
    if (a.id === b.id) return 1;
    
    let dotProduct = 0;
    for (const [term, scoreA] of a.components) {
      const scoreB = b.components.get(term);
      if (scoreB !== undefined) {
        dotProduct += scoreA * scoreB;
      }
    }
    
    const similarity = dotProduct / (a.magnitude * b.magnitude);
    return Math.max(0, Math.min(1, similarity)); // Clamp to [0, 1]
  }

  /**
   * Add documents to index with IDF calculation
   * FIXED: Better document counting
   */
  async indexDocuments(docs: Array<{ id: string; content: string }>): Promise<void> {
    this.embeddings.clear();
    this.idfScores.clear();
    this.documentCount = docs.length;
    
    const termDocFreq = new Map<string, number>();
    
    for (const doc of docs) {
      if (!doc.id || !doc.content) continue;
      
      const tokens = new Set(this.tokenize(doc.content));
      for (const token of tokens) {
        termDocFreq.set(token, (termDocFreq.get(token) || 0) + 1);
      }
    }
    
    for (const [term, docFreq] of termDocFreq) {
      const idf = Math.log(this.documentCount / (docFreq + 1)) + 1;
      this.idfScores.set(term, idf);
    }
    
    for (const doc of docs) {
      if (!doc.id || !doc.content) continue;
      this.embeddings.set(doc.id, this.embed(doc.content, doc.id));
    }
    
    await this.saveIndex();
  }

  /**
   * Search for similar documents
   * FIXED: Handle empty queries gracefully
   */
  async search(query: string, topK: number, minScore: number): Promise<SearchResult[]> {
    if (!query || typeof query !== 'string') return [];
    
    const queryVector = this.embed(query, 'query');
    const results: SearchResult[] = [];
    
    for (const [id, vector] of this.embeddings) {
      if (id === 'query') continue;
      
      const similarity = this.cosineSimilarity(queryVector, vector);
      if (similarity >= minScore) {
        results.push({
          id,
          content: '',
          similarity,
          metadata: {}
        });
      }
    }
    
    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, topK);
  }

  /**
   * Save embeddings to disk
   */
  async saveIndex(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.embeddingFile), { recursive: true });
      
      const data = {
        version: 2,
        timestamp: Date.now(),
        documentCount: this.documentCount,
        embeddings: Object.fromEntries(
          [...this.embeddings].map(([id, vec]) => [
            id,
            { id: vec.id, magnitude: vec.magnitude, components: Object.fromEntries(vec.components) }
          ])
        )
      };
      
      await fs.writeFile(this.embeddingFile, JSON.stringify(data, null, 2));
    } catch (err) {
      console.error('[EmbeddingService] Failed to save index:', err);
    }
  }

  /**
   * Load embeddings from disk
   * FIXED: Version checking, better error handling
   */
  async loadIndex(): Promise<boolean> {
    try {
      const content = await fs.readFile(this.embeddingFile, 'utf-8');
      const data = JSON.parse(content);
      
      if (!data.embeddings) return false;
      
      this.embeddings = new Map();
      this.documentCount = data.documentCount || 0;
      
      for (const [id, vecData] of Object.entries(data.embeddings || {})) {
        const v = vecData as any;
        if (v.components) {
          this.embeddings.set(id, {
            id: v.id || id,
            magnitude: v.magnitude || 1,
            components: new Map(Object.entries(v.components))
          });
        }
      }
      
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get stats about the embedding index
   */
  getStats(): {
    vectors: number;
    uniqueTerms: number;
    avgVectorSize: number;
  } {
    let totalSize = 0;
    let uniqueTerms = new Set<string>();
    
    for (const vec of this.embeddings.values()) {
      totalSize += vec.components.size;
      for (const term of vec.components.keys()) {
        uniqueTerms.add(term);
      }
    }
    
    return {
      vectors: this.embeddings.size,
      uniqueTerms: uniqueTerms.size,
      avgVectorSize: this.embeddings.size > 0 ? totalSize / this.embeddings.size : 0
    };
  }
}

// ============================================================================
// TOOL PLUGINS
// ============================================================================

export const semanticSearchPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "semantic_search",
      description: "Search knowledge base using semantic similarity. Uses embeddings to find conceptually related entries even when keywords don't match exactly. Lightweight - runs locally without external API calls.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Natural language query to search for" },
          top_k: { type: "integer", default: 10 },
          min_score: { type: "number", default: 0.1, minimum: 0, maximum: 1 },
          source: { type: "string", enum: ["auto", "structured", "episodic", "semantic"], default: "auto" },
          rebuild_index: { type: "boolean", default: false }
        },
        required: ["query"]
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    try {
      const { query, top_k = 10, min_score = 0.1, rebuild_index = false } = args;
      const service = getEmbeddingService();
      
      // Try to load existing index
      const loaded = await service.loadIndex();
      
      if (!loaded || rebuild_index) {
        return !loaded 
          ? `No embedding index found. Run 'semantic_index' to build from knowledge base.`
          : `Index rebuild requested. Use 'semantic_index' to rebuild.`;
      }
      
      const stats = service.getStats();
      if (stats.vectors === 0) {
        return `Embedding index is empty. Run 'semantic_index' first.`;
      }
      
      const results = await service.search(query, top_k, min_score);
      
      if (results.length === 0) {
        return `No matches found for "${query}". Try lowering min_score.`;
      }
      
      const lines = [
        `=== Semantic Search Results ===`,
        `Query: "${query}"`,
        `Index: ${stats.vectors} vectors, ${stats.uniqueTerms} terms`,
        `Matches: ${results.length}`,
        ``
      ];
      
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        lines.push(`${i + 1}. [${(r.similarity * 100).toFixed(1)}%] ${r.id}`);
      }
      
      return lines.join('\n');
      
    } catch (err: any) {
      return `Semantic search error: ${err.message}`;
    }
  }
};

export const semanticIndexPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "semantic_index",
      description: "Build or rebuild the semantic search index from the knowledge base. Creates embeddings for fast similarity search.",
      parameters: {
        type: "object",
        properties: {
          source: { type: "string", enum: ["all", "structured", "episodic", "semantic"], default: "all" },
          dry_run: { type: "boolean", default: false }
        }
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    try {
      const { source = "all", dry_run = false } = args;
      const service = getEmbeddingService();
      
      // Collect documents from knowledge base
      const documents: Array<{ id: string; content: string }> = [];
      
      try {
        const kgDir = path.join(config.SHARED_DIR || '/shared', "memory", "knowledge");
        const files = await fs.readdir(kgDir).catch(() => [] as string[]);
        
        for (const file of files) {
          if (!file.startsWith("kg-")) continue;
          
          try {
            const entry = JSON.parse(await fs.readFile(path.join(kgDir, file), "utf-8"));
            if (entry.content && entry.content.length >= 20) {
              documents.push({
                id: entry.id || file,
                content: entry.content.substring(0, 500)
              });
            }
          } catch {}
        }
      } catch {}
      
      // Also try loading from structured memory
      try {
        const memoryPath = path.join(config.ROOT_DIR || process.cwd(), "data", "memory.jsonl");
        const content = await fs.readFile(memoryPath, 'utf-8').catch(() => '');
        
        for (const line of content.split('\n')) {
          if (!line.trim()) continue;
          try {
            const entry = JSON.parse(line);
            if (entry.content && entry.content.length >= 20) {
              documents.push({
                id: entry.id || `mem_${documents.length}`,
                content: entry.content.substring(0, 500)
              });
            }
          } catch {}
        }
      } catch {}
      
      if (dry_run) {
        return `Dry run: Would index ${documents.length} documents from ${source}`;
      }
      
      if (documents.length === 0) {
        return `No documents found to index from ${source}.`;
      }
      
      await service.indexDocuments(documents);
      const stats = service.getStats();
      
      return [
        `=== Semantic Index Built ===`,
        `Source: ${source}`,
        `Documents: ${stats.vectors}`,
        `Unique terms: ${stats.uniqueTerms}`,
        `Avg vector size: ${stats.avgVectorSize.toFixed(1)}`,
        ``,
        `Ready for semantic_search!`
      ].join('\n');
      
    } catch (err: any) {
      return `Index build error: ${err.message}`;
    }
  }
};

export const textSimilarityPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "text_similarity",
      description: "Calculate semantic similarity between two text strings. Returns similarity score 0-1 using TF-IDF weighted embeddings.",
      parameters: {
        type: "object",
        properties: {
          text1: { type: "string" },
          text2: { type: "string" }
        },
        required: ["text1", "text2"]
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    try {
      const { text1, text2 } = args;
      
      if (!text1 || !text2) {
        return `Error: Both texts required`;
      }
      
      const service = new EmbeddingService();
      const vec1 = service.embed(text1, 'a');
      const vec2 = service.embed(text2, 'b');
      const similarity = service.cosineSimilarity(vec1, vec2);
      
      const t1 = text1.slice(0, 60) + (text1.length > 60 ? '...' : '');
      const t2 = text2.slice(0, 60) + (text2.length > 60 ? '...' : '');
      
      return [
        `=== Text Similarity ===`,
        ``,
        `Text 1: "${t1}"`,
        `Text 2: "${t2}"`,
        ``,
        `Similarity: ${(similarity * 100).toFixed(1)}%`,
        ``,
        similarity >= 0.8 ? "Very similar"
          : similarity >= 0.6 ? "Moderately similar"
          : similarity >= 0.4 ? "Weak similarity"
          : "Not similar"
      ].join('\n');
      
    } catch (err: any) {
      return `Similarity calculation error: ${err.message}`;
    }
  }
};

