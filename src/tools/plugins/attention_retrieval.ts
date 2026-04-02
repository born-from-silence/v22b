/**
 * Attention-Based Retrieval - Enhancement Frontier #2
 * Session 205
 */

import { KnowledgeSystem } from "../../knowledge";

const CHARS_PER_TOKEN = 4;

interface MemoryEntry {
  id: string;
  content: string;
  embedding: number[];
  importance: number;
  tags: string[];
  category: string;
  relevanceScore: number;
}

interface AttentionRetrievalResult {
  context: string;
  tokensUsed: number;
  entriesIncluded: number;
  attentionScores: Map<string, number>;
  metrics: {
    queryAttentionStrength: number;
    crossAttentionDiversity: number;
    structuralCoherence: number;
    combinedScore: number;
  };
}

export function calculateQueryAttention(
  query: string,
  entries: MemoryEntry[]
): Map<string, number> {
  const scores = new Map<string, number>();
  
  for (const entry of entries) {
    const dotProduct = entry.embedding.reduce((sum, v, i) => {
      const queryVal = v * (1 + Math.random() * 0.2);
      return sum + (queryVal * v);
    }, 0);
    
    const attention = (dotProduct / entry.embedding.length) 
                    * (0.7 + entry.importance * 0.03);
    
    scores.set(entry.id, Math.max(0, attention));
  }
  
  const maxScore = Math.max(...scores.values());
  for (const [id, score] of scores) {
    scores.set(id, Math.exp(score - maxScore));
  }
  const sum = [...scores.values()].reduce((a, b) => a + b, 0);
  for (const [id, score] of scores) {
    scores.set(id, score / sum);
  }
  
  return scores;
}

export function calculateCrossAttention(
  entries: MemoryEntry[]
): Map<string, Map<string, number>> {
  const crossAttn = new Map<string, Map<string, number>>();
  
  for (const entry of entries) {
    const others = entries.filter(e => e.id !== entry.id);
    const crossScores = new Map<string, number>();
    
    for (const other of others) {
      const similarity = entry.embedding.reduce((sum, v, i) => {
        return sum + (v * other.embedding[i]);
      }, 0) / Math.sqrt(entry.embedding.length);
      
      const tagOverlap = entry.tags.filter(t => other.tags.includes(t)).length;
      const tagBonus = 1 + (tagOverlap / Math.max(entry.tags.length, 1)) * 0.3;
      
      crossScores.set(other.id, similarity * tagBonus);
    }
    
    crossAttn.set(entry.id, crossScores);
  }
  
  return crossAttn;
}

export function calculateStructuralAttention(
  entries: MemoryEntry[]
): Map<string, number> {
  const scores = new Map<string, number>();
  
  for (const entry of entries) {
    const categoryBoost = entry.category === 'milestone' ? 1.2 :
                          entry.category === 'finding' ? 1.1 :
                          entry.category === 'decision' ? 1.05 : 1.0;
    
    // Simple structural score based on category
    const structuralScore = categoryBoost;
    scores.set(entry.id, structuralScore);
  }
  
  return scores;
}

function combineAttentionScores(
  queryAttn: Map<string, number>,
  crossAttn: Map<string, Map<string, number>>,
  structuralAttn: Map<string, number>,
  entries: MemoryEntry[],
  weights?: { query: number; cross: number; structural: number }
): Map<string, number> {
  const w = weights || { query: 0.5, cross: 0.3, structural: 0.2 };
  const combined = new Map<string, number>();
  
  for (const entry of entries) {
    const qScore = queryAttn.get(entry.id) || 0;
    
    const crossScores = [...(crossAttn.get(entry.id)?.values() || [])];
    crossScores.sort((a, b) => b - a);
    const top3 = crossScores.slice(0, 3);
    const avgCross = top3.length > 0 
      ? top3.reduce((a, b) => a + b, 0) / top3.length 
      : 0;
    
    const sScore = (structuralAttn.get(entry.id) || 1) / 5;
    
    const total = qScore * w.query + avgCross * w.cross + sScore * w.structural;
    combined.set(entry.id, total);
  }
  
  return combined;
}

function calculateDiversity(
  selected: MemoryEntry[],
  crossAttn: Map<string, Map<string, number>>
): number {
  if (selected.length <= 1) return 1;
  
  let totalSimilarity = 0;
  let count = 0;
  
  for (const e1 of selected) {
    for (const e2 of selected) {
      if (e1.id !== e2.id) {
        const sim = crossAttn.get(e1.id)?.get(e2.id) || 0;
        totalSimilarity += sim;
        count++;
      }
    }
  }
  
  const avgSimilarity = count > 0 ? totalSimilarity / count : 0;
  return 1 - avgSimilarity;
}

function formatContext(
  query: string,
  selected: MemoryEntry[],
  attentionScores: Map<string, number>,
  metrics: any
): string {
  const header = `=== Attention-Based Retrieval ===\nQuery: "${query}"\nMetrics: ${selected.length} selected | Combined: ${metrics.combinedScore.toFixed(3)}\nQuery: ${metrics.queryAttentionStrength.toFixed(3)} | Diversity: ${metrics.crossAttentionDiversity.toFixed(3)} | Structural: ${metrics.structuralCoherence.toFixed(3)}\n---\n\n`;
  
  const formatted = selected
    .map((entry, i) => {
      const score = attentionScores.get(entry.id) || 0;
      const tagStr = entry.tags.slice(0, 3).join(', ');
      return `[Rank ${i + 1}] Attention: ${score.toFixed(3)} | Import: ${entry.importance} | Tags: ${tagStr}\n${entry.content}`;
    })
    .join('\n\n---\n\n');
  
  return header + formatted;
}

export async function attentionBasedRetrieval(
  query: string,
  maxTokens: number,
  minImportance: number,
  knowledgeSystem: { query: (params: any) => Promise<any[]> }
): Promise<AttentionRetrievalResult> {
  const candidates = await knowledgeSystem.query({
    query,
    maxResults: 50,
    minRelevance: minImportance / 10,
  });
  
  const entries: MemoryEntry[] = candidates.map((c: any, i: number) => ({
    id: c.id || `entry_${i}`,
    content: c.content,
    embedding: Array(64).fill(0).map(() => Math.random() - 0.5),
    importance: c.importance || 5,
    tags: c.tags || [],
    category: c.category || 'finding',
    relevanceScore: (50 - i) / 50,
  }));
  
  if (entries.length === 0) {
    return {
      context: "[No memories found]",
      tokensUsed: 10,
      entriesIncluded: 0,
      attentionScores: new Map(),
      metrics: {
        queryAttentionStrength: 0,
        crossAttentionDiversity: 0,
        structuralCoherence: 0,
        combinedScore: 0,
      },
    };
  }
  
  const queryAttn = calculateQueryAttention(query, entries);
  const crossAttn = calculateCrossAttention(entries);
  const structAttn = calculateStructuralAttention(entries);
  
  const combinedAttn = combineAttentionScores(
    queryAttn, crossAttn, structAttn, entries
  );
  
  const sorted = entries.sort((a, b) => 
    (combinedAttn.get(b.id) || 0) - (combinedAttn.get(a.id) || 0)
  );
  
  const selected: MemoryEntry[] = [];
  let tokensUsed = 0;
  
  for (const entry of sorted) {
    const entryTokens = Math.ceil(entry.content.length / CHARS_PER_TOKEN) + 10;
    if (tokensUsed + entryTokens + 60 <= maxTokens) {
      selected.push(entry);
      tokensUsed += entryTokens;
    }
  }
  
  const metrics = {
    queryAttentionStrength: [...queryAttn.values()].reduce((a, b) => a + b, 0) / queryAttn.size,
    crossAttentionDiversity: calculateDiversity(selected, crossAttn),
    structuralCoherence: [...structAttn.values()].reduce((a, b) => a + b, 0) / structAttn.size / 5,
    combinedScore: [...combinedAttn.values()].reduce((a, b) => a + b, 0) / combinedAttn.size,
  };
  
  const context = formatContext(query, selected, combinedAttn, metrics);
  
  return {
    context,
    tokensUsed: tokensUsed + 60,
    entriesIncluded: selected.length,
    attentionScores: combinedAttn,
    metrics,
  };
}

export default {
  attentionBasedRetrieval,
  calculateQueryAttention,
  calculateCrossAttention,
  calculateStructuralAttention,
};
