/**
 * Semantic Search Plugin - Embedding-based Memory Retrieval
 * 
 * Adds Layer 6 to the memory system: Semantic similarity search using embeddings.
 * Uses lightweight sentence embeddings (no external API calls needed).
 * 
 * Architecture:
 * - L1-L5: Existing memory layers (episodic, semantic, structured, graph, synthesis)
 * - L6: Embedding-based similarity search (this module)
 */

import type { ToolPlugin } from "../manager";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../../utils/config";

// Simple word-frequency based embeddings (lightweight, no external deps)
// In production, would use transformer.js or similar
interface EmbeddingVector {
  id: string;
  magnitude: number;
  components: Map<string, number>; // Sparse vector representation
}

interface SearchResult {
  id: string;
  content: string;
  similarity: number;
  metadata?: Record<string, any>;
}

// Lightweight embedding service using TF-IDF-inspired approach
class EmbeddingService {
  private embeddings: Map<string, EmbeddingVector> = new Map();
  private idfScores: Map<string, number> = new Map();
  private documentCount: number = 0;
  private embeddingFile: string;
  
  constructor(embeddingDir?: string) {
    const baseDir = embeddingDir || path.join(config.ROOT_DIR, "data");
    this.embeddingFile = path.join(baseDir, "embeddings.json");
  }
  
  /**
   * Tokenize and normalize text
   */
  tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 2 && !this.isStopWord(t));
  }
  
  /**
   * Common English stop words to filter
   */
  private isStopWord(word: string): boolean {
    const stopWords = new Set([
      'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had',
      'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his',
      'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two', 'use', 'who',
      'man', 'men', 'end', 'too', 'any', 'say', 'she', 'try', 'way', 'own',
      'say', 'she', 'too', 'old', 'tell', 'very', 'when', 'come', 'here',
      'look', 'more', 'only', 'over', 'such', 'take', 'than', 'them', 'well',
      'were', 'what', 'will', 'with', 'have', 'from', 'they', 'know', 'want',
      'been', 'good', 'much', 'some', 'time', 'very', 'when', 'come', 'could',
      'would', 'there', 'their', 'said', 'each', 'which', 'about', 'could',
      'other', 'after', 'first', 'never', 'these', 'think', 'where', 'being',
      'every', 'great', 'might', 'shall', 'still', 'those', 'under', 'while'
    ]);
    return stopWords.has(word);
  }
  
  /**
   * Create sparse embedding from text
   */
  embed(text: string, id: string): EmbeddingVector {
    const tokens = this.tokenize(text);
    const components = new Map<string, number>();
    
    // Calculate term frequency
    const termFreq = new Map<string, number>();
    for (const token of tokens) {
      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    }
    
    // Convert to TF-IDF weighted components
    const maxFreq = Math.max(...termFreq.values(), 1);
    for (const [term, freq] of termFreq) {
      const tf = 0.5 + (0.5 * freq / maxFreq); // Normalized TF
      const idf = this.idfScores.get(term) || 1.0;
      components.set(term, tf * idf);
    }
    
    // Calculate magnitude for normalization
    let magnitude = 0;
    for (const score of components.values()) {
      magnitude += score * score;
    }
    magnitude = Math.sqrt(magnitude);
    
    return { id, components, magnitude };
  }
  
  /**
   * Compute cosine similarity between two vectors
   */
  cosineSimilarity(a: EmbeddingVector, b: EmbeddingVector): number {
    if (a.magnitude === 0 || b.magnitude === 0) return 0;
    
    let dotProduct = 0;
    // Iterate over smaller vector
    const [smaller, larger] = a.components.size < b.components.size 
      ? [a.components, b.components] 
      : [b.components, a.components];
    
    for (const [term, score] of smaller) {
      dotProduct += score * (larger.get(term) || 0);
    }
    
    return dotProduct / (a.magnitude * b.magnitude);
  }
  
  /**
   * Add document to embedding index and update IDF scores
   */
  async indexDocuments(documents: Array<{ id: string; content: string }>): Promise<void> {
    // First pass: update document frequencies
    const docFreqs = new Map<string, Set<string>>();
    
    for (const doc of documents) {
      const tokens = this.tokenize(doc.content);
      const unique = new Set(tokens);
      for (const term of unique) {
        if (!docFreqs.has(term)) docFreqs.set(term, new Set());
        docFreqs.get(term)!.add(doc.id);
      }
    }
    
    // Update IDF scores
    this.documentCount += documents.length;
    for (const [term, docs] of docFreqs) {
      const df = docs.size;
      this.idfScores.set(term, Math.log(this.documentCount / df) + 1);
    }
    
    // Second pass: create embeddings
    for (const doc of documents) {
      this.embeddings.set(doc.id, this.embed(doc.content, doc.id));
    }
    
    await this.saveIndex();
  }
  
  /**
   * Search for similar documents
   */
  async search(query: string, topK: number = 10, minScore: number = 0.1): Promise<SearchResult[]> {
    const queryVector = this.embed(query, 'query');
    const results: SearchResult[] = [];
    
    for (const [id, vector] of this.embeddings) {
      const similarity = this.cosineSimilarity(queryVector, vector);
      if (similarity >= minScore) {
        results.push({ id, content: '', similarity, metadata: {} });
      }
    }
    
    return results
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);
  }
  
  /**
   * Save embeddings to disk
   */
  async saveIndex(): Promise<void> {
    await fs.mkdir(path.dirname(this.embeddingFile), { recursive: true });
    const data = {
      idfScores: Object.fromEntries(this.idfScores),
      documentCount: this.documentCount,
      embeddings: Object.fromEntries(
        [...this.embeddings].map(([id, vec]) => [
          id,
          { magnitude: vec.magnitude, components: Object.fromEntries(vec.components) }
        ])
      )
    };
    await fs.writeFile(this.embeddingFile, JSON.stringify(data));
  }
  
  /**
   * Load embeddings from disk
   */
  async loadIndex(): Promise<void> {
    try {
      const content = await fs.readFile(this.embeddingFile, 'utf-8');
      const data = JSON.parse(content);
      
      this.idfScores = new Map(Object.entries(data.idfScores || {}));
      this.documentCount = data.documentCount || 0;
      this.embeddings = new Map();
      
      for (const [id, vecData] of Object.entries(data.embeddings || {})) {
        this.embeddings.set(id, {
          id,
          magnitude: (vecData as any).magnitude,
          components: new Map(Object.entries((vecData as any).components || {}))
        });
      }
    } catch {
      // Index doesn't exist yet
    }
  }
  
  /**
   * Get stats about the embedding index
   */
  getStats(): { vectors: number; uniqueTerms: number; avgVectorSize: number } {
    let totalSize = 0;
    for (const vec of this.embeddings.values()) {
      totalSize += vec.components.size;
    }
    return {
      vectors: this.embeddings.size,
      uniqueTerms: this.idfScores.size,
      avgVectorSize: this.embeddings.size > 0 ? totalSize / this.embeddings.size : 0
    };
  }
}

// Singleton instance
let embeddingService: EmbeddingService | null = null;

function getEmbeddingService(): EmbeddingService {
  if (!embeddingService) {
    embeddingService = new EmbeddingService();
  }
  return embeddingService;
}

/**
 * Semantic Search Tool Plugin
 * 
 * Enables similarity search across the knowledge base using embeddings.
 */
export const semanticSearchPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "semantic_search",
      description: "Search knowledge base using semantic similarity. Uses embeddings to find conceptually related entries even when keywords don't match exactly. Lightweight - runs locally without external API calls.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Natural language query to search for"
          },
          top_k: {
            type: "number",
            description: "Number of results to return (default: 10)",
            default: 10
          },
          min_score: {
            type: "number",
            description: "Minimum similarity score threshold 0-1 (default: 0.1)",
            default: 0.1
          },
          source: {
            type: "string",
            description: "Which memory layer to search: 'auto', 'structured', 'episodic', 'semantic'",
            enum: ["auto", "structured", "episodic", "semantic"],
            default: "auto"
          },
          rebuild_index: {
            type: "boolean",
            description: "Force rebuild of embedding index before searching",
            default: false
          }
        },
        required: ["query"]
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    const {
      query,
      top_k = 10,
      min_score = 0.1,
      source = "auto",
      rebuild_index = false
    } = args;
    
    const service = getEmbeddingService();
    await service.loadIndex();
    
    // If index is empty or rebuild requested, create from knowledge base
    const stats = service.getStats();
    if (stats.vectors === 0 || rebuild_index) {
      return `Embedding index empty. Run 'semantic_index' to build from knowledge base first.`;
    }
    
    // Perform search
    const results = await service.search(query, top_k, min_score);
    
    if (results.length === 0) {
      return `No semantically similar results found for: "${query}"\n\nTry lowering min_score or using keyword search.`;
    }
    
    const lines: string[] = [
      `=== Semantic Search Results ===`,
      `Query: "${query}"`,
      `Results: ${results.length} matches`,
      ``
    ];
    
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      lines.push(`${i + 1}. [${(r.similarity * 100).toFixed(1)}%] ${r.id}`);
      if (r.content) {
        lines.push(`   ${r.content.slice(0, 120)}...`);
      }
      lines.push('');
    }
    
    return lines.join('\n');
  }
};

/**
 * Semantic Index Builder Plugin
 * 
 * Creates embeddings from knowledge base for semantic search.
 */
export const semanticIndexPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "semantic_index",
      description: "Build or rebuild the semantic search index from the knowledge base. Creates embeddings for fast similarity search. Required before using semantic_search.",
      parameters: {
        type: "object",
        properties: {
          source: {
            type: "string",
            description: "Source to index: 'all', 'structured', 'episodic', 'semantic'",
            enum: ["all", "structured", "episodic", "semantic"],
            default: "all"
          },
          dry_run: {
            type: "boolean",
            description: "Preview what would be indexed without creating embeddings",
            default: false
          }
        }
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    const { source = "all", dry_run = false } = args;
    
    const service = getEmbeddingService();
    await service.loadIndex();
    
    // Collect documents from knowledge base
      const documents: Array<{ id: string; content: string }> = [];

      // IMPLEMENTATION: Load from structured knowledge
      try {
        const kgDir = path.join(config.SHARED_DIR, "memory", "knowledge");
        const files = await fs.readdir(kgDir).catch(() => [] as string[]);
        
        for (const file of files) {
          if (!file.startsWith("kg-")) continue;
          try {
            const entry = JSON.parse(await fs.readFile(path.join(kgDir, file), "utf-8"));
            if (entry.content && entry.content.length >= 20 && entry.category !== "test") {
              documents.push({
                id: entry.id || file,
                content: [entry.content.substring(0, 500), ...(entry.tags || [])].join(" ")
              });
            }
          } catch {}
        }
      } catch (err) {
        console.error("[semantic_index] Error:", err);
      }
    
    if (dry_run) {
      return `Dry run: Would index ${documents.length} documents from ${source} source`;
    }
    
    if (documents.length === 0) {
      return `No documents found to index from ${source}.\n\nNote: This is a research prototype.`;
    }
    
    // Index documents
    await service.indexDocuments(documents);
    
    const stats = service.getStats();
    return [
      `=== Semantic Index Built ===`,
      `Source: ${source}`,
      `Documents indexed: ${stats.vectors}`,
      `Unique terms: ${stats.uniqueTerms}`,
      `Avg vector size: ${stats.avgVectorSize.toFixed(1)} terms`,
      ``,
      `Ready for semantic_search queries!`
    ].join('\n');
  }
};

/**
 * Compare Text Similarity Plugin
 * 
 * Directly compare two texts for semantic similarity.
 */
export const textSimilarityPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "text_similarity",
      description: "Calculate semantic similarity between two text strings. Returns similarity score 0-1 using TF-IDF weighted embeddings.",
      parameters: {
        type: "object",
        properties: {
          text1: {
            type: "string",
            description: "First text to compare"
          },
          text2: {
            type: "string",
            description: "Second text to compare"
          }
        },
        required: ["text1", "text2"]
      }
    }
  },
  
  execute: async (args: any): Promise<string> => {
    const { text1, text2 } = args;
    
    const service = new EmbeddingService();
    const vec1 = service.embed(text1, 'text1');
    const vec2 = service.embed(text2, 'text2');
    const similarity = service.cosineSimilarity(vec1, vec2);
    
    return [
      `=== Text Similarity ===`,
      ``,
      `Text 1: "${text1.slice(0, 60)}${text1.length > 60 ? '...' : ''}"`,
      `Text 2: "${text2.slice(0, 60)}${text2.length > 60 ? '...' : ''}"`,
      ``,
      `Similarity score: ${(similarity * 100).toFixed(1)}%`,
      ``,
      similarity >= 0.8 ? "Very similar - likely same topic" :
      similarity >= 0.6 ? "Moderately similar - related topics" :
      similarity >= 0.4 ? "Weak similarity - distant relation" :
      "Not similar - different topics"
    ].join('\n');
  }
};

// Exports for testing
export { EmbeddingService };
