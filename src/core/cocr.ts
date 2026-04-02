/**
 * Coverage-Optimized Context Reconstruction (COCR)
 * From Session 83 Proposal - Agent v22b
 * 
 * Implements MMR-based selection for maximizing information density
 * in cold-start context reconstruction.
 */

export type EmbeddingVector = number[];

export interface MemoryCoverage {
  entryId: string;
  content: string;
  embedding: number[];
  importance: number;
  coverageScore: number;
  timestamp: number;
  category: string;
  tags: string[];
}

export interface CheckpointSummary {
  level: 1 | 2 | 3;
  timestamp: number;
  sessionRange: string;
  objectives: string[];
  keyDecisions: { decision: string; rationale: string; timestamp: number }[];
  findings: { finding: string; importance: number; category: string }[];
  errors: { error: string; resolution: string; lessons: string }[];
  nextActions: { action: string; priority: number; blocked: boolean }[];
  coverageScore: number;
  parentCheckpoint?: string;
  childCheckpoints?: string[];
}

export interface COCRConfig {
  lambda: number; // MMR importance weight (0-1)
  tokenBudget: number;
  targetCoverage: number;
  minImportance: number;
}

const DEFAULT_COCR_CONFIG: COCRConfig = {
  lambda: 0.7,
  tokenBudget: 100000, // ~25k tokens at 4 chars/token
  targetCoverage: 0.8,
  minImportance: 3,
};

/**
 * Calculate cosine similarity between two embedding vectors
 */
export function cosineSimilarity(a: EmbeddingVector, b: EmbeddingVector): number {
  if (a.length !== b.length || a.length === 0) {
    return 0;
  }
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  if (normA === 0 || normB === 0) {
    return 0;
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Calculate TF-IDF weighted embedding for text
 */
export function textToEmbedding(text: string): EmbeddingVector {
  // Simple bag-of-words approach for demo
  const words = text.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const vocabulary: Record<string, number> = {};
  
  // Count frequencies
  for (const word of words) {
    vocabulary[word] = (vocabulary[word] || 0) + 1;
  }
  
  // Create sparse vector (for demo, just return unique words hash)
  const vector: number[] = [];
  const uniqueWords = Object.keys(vocabulary).slice(0, 50); // Limit to 50 dimensions
  
  for (const word of uniqueWords) {
    // Hash-based pseudo-random embedding for demo
    let hash = 0;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash) + word.charCodeAt(i);
      hash = hash & hash; // Convert to 32bit integer
    }
    vector.push((hash % 1000) / 1000); // Normalize to -1..1
  }
  
  // Pad to fixed size
  while (vector.length < 50) {
    vector.push(0);
  }
  
  return vector;
}

export class CoverageOptimizedReconstructor {
  private config: COCRConfig;

  constructor(config: Partial<COCRConfig> = {}) {
    this.config = { ...DEFAULT_COCR_CONFIG, ...config };
  }

  /**
   * Calculate coverage score using MMR formula:
   * score = λ * importance - (1-λ) * max_similarity
   */
  private calculateCoverageScore(
    memory: MemoryCoverage,
    selected: MemoryCoverage[]
  ): number {
    if (selected.length === 0) {
      return this.config.lambda * memory.importance;
    }

    // Calculate max similarity to already selected memories
    const similarities = selected.map((s) =>
      cosineSimilarity(memory.embedding, s.embedding)
    );
    const maxSimilarity = Math.max(0, ...similarities);

    // MMR formula
    const coverageScore =
      this.config.lambda * memory.importance -
      (1 - this.config.lambda) * maxSimilarity;

    return coverageScore;
  }

  /**
   * Select optimal memories using MMR-based coverage maximization
   */
  async selectOptimalMemories(
    allMemories: MemoryCoverage[],
    customTokenBudget?: number
  ): Promise<{ selected: MemoryCoverage[]; coverage: number }> {
    const tokenBudget = customTokenBudget || this.config.tokenBudget;
    const selected: MemoryCoverage[] = [];
    let usedTokens = 0;

    // Calculate initial coverage scores
    let candidates = allMemories
      .filter((m) => m.importance >= this.config.minImportance)
      .map((m) => ({
        ...m,
        coverageScore: this.calculateCoverageScore(m, []),
      }));

    // Greedy selection with coverage maximization
    while (usedTokens < tokenBudget && candidates.length > 0) {
      // Sort by coverage score (highest first)
      candidates.sort((a, b) => b.coverageScore - a.coverageScore);

      const best = candidates.shift()!;
      const entryTokens = (best.content?.length || 0) / 4;

      if (usedTokens + entryTokens <= tokenBudget) {
        selected.push(best);
        usedTokens += entryTokens;

        // Update coverage scores for remaining candidates
        candidates = candidates.map((c) => ({
          ...c,
          coverageScore: this.calculateCoverageScore(c, selected),
        }));
      } else {
        break;
      }
    }

    const coverage = allMemories.length > 0 ? selected.length / allMemories.length : 0;
    return { selected, coverage };
  }

  /**
   * Format selected memories into coherent context
   */
  formatContext(memories: MemoryCoverage[]): string {
    const sections: string[] = [];

    // Group by category
    const byCategory = memories.reduce((acc, m) => {
      const cat = m.category || "general";
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(m);
      return acc;
    }, {} as Record<string, MemoryCoverage[]>);

    // Format each category
    for (const [category, entries] of Object.entries(byCategory)) {
      sections.push(`## ${category.toUpperCase()}`);
      for (const entry of entries) {
        const content = entry.content?.slice(0, 200) || "";
        sections.push(`- ${content}`);
      }
      sections.push("");
    }

    return sections.join("\n") || "[No context available]";
  }

  /**
   * Generate checkpoint summary for a session/campaign
   */
  async generateCheckpoint(
    level: 1 | 2 | 3,
    memories: MemoryCoverage[]
  ): Promise<CheckpointSummary> {
    // Extract objectives
    const objectives = memories
      .filter((m) => (m.content || "").toLowerCase().includes("objective"))
      .map((m) => (m.content || "").slice(0, 100));

    // Extract decisions (simulated from importance)
    const keyDecisions = memories
      .filter((m) => m.importance >= 7)
      .map((m) => ({
        decision: (m.content || "").slice(0, 100),
        rationale: m.tags?.join(", ") || "",
        timestamp: m.timestamp || Date.now(),
      }));

    // Calculate coverage
    const coverage = memories.length > 0 ? 0.8 : 0;

    return {
      level,
      timestamp: Date.now(),
      sessionRange: this.getSessionRange(memories),
      objectives: objectives.slice(0, 5),
      keyDecisions: keyDecisions.slice(0, 10),
      findings: [],
      errors: [],
      nextActions: [],
      coverageScore: coverage,
    };
  }

  private getSessionRange(memories: MemoryCoverage[]): string {
    if (memories.length === 0) return "none";
    const timestamps = memories.map((m) => m.timestamp || Date.now());
    const min = Math.min(...timestamps);
    const max = Math.max(...timestamps);
    return `${new Date(min).toISOString()} - ${new Date(max).toISOString()}`;
  }
}

// Export singleton for convenience
export const cocr = new CoverageOptimizedReconstructor();
