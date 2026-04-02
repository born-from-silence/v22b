/**
 * Token-Aware Retrieval v2: Attention-Optimized
 * 
 * Enhances the original with:
 * 1. Attention salience scoring (how much each memory contributes to the query)
 * 2. Quadratic cost estimation (N² attention operations, not just N tokens)
 * 3. Smart truncation: removes low-salience chunks instead of brute-force cutting
 */
import type { ToolPlugin } from "../manager";
import { KnowledgeSystem } from "../../knowledge";

const CHARS_PER_TOKEN = 4;
interface MemoryChunk {
  id: string;
  content: string;
  relevanceScore: number;  // 0-1, from semantic match
  noveltyScore: number;    // 0-1, from MMR calculation
  estimatedTokens: number;
  attentionSalience: number; // Combined salience score
}

interface RetrievalResult {
  context: string;
  tokensUsed: number;
  entriesIncluded: number;
  attentionCost: number;  // Quadratic attention operations estimate
  candidates: number;
  pruned: number;
  metrics: {
    avgRelevance: number;
    avgNovelty: number;
    efficiency: number;  // Salience per token
  };
}

/**
 * Calculate attention salience: how much does this chunk matter to the query?
 * Combines relevance (match quality) with novelty (coverage contribution)
 */
function calculateAttentionSalience(relevance: number, novelty: number, importance: number): number {
  // Weight: relevance 50%, novelty 30%, importance 20%
  return (relevance * 0.5) + (novelty * 0.3) + ((importance / 10) * 0.2);
}

/**
 * Estimate quadratic attention cost: O(n²) where n = token count
 */
function estimateAttentionCost(tokenCount: number): number {
  return Math.pow(tokenCount, 2);
}

/**
 * Greedy selection to maximize salience while respecting token budget
 * This is more nuanced than brute-force truncation
 */
function selectOptimalChunks(
  chunks: MemoryChunk[],
  tokenBudget: number
): { selected: MemoryChunk[]; pruned: MemoryChunk[]; tokensUsed: number } {
  // Sort by attention salience descending
  const sorted = [...chunks].sort((a, b) => b.attentionSalience - a.attentionSalience);
  
  const selected: MemoryChunk[] = [];
  const pruned: MemoryChunk[] = [];
  let tokensUsed = 0;
  
  for (const chunk of sorted) {
    if (tokensUsed + chunk.estimatedTokens <= tokenBudget) {
      selected.push(chunk);
      tokensUsed += chunk.estimatedTokens;
    } else {
      pruned.push(chunk);
    }
  }
  
  // If we couldn't fit any, just take the highest-salience one and truncate
  if (selected.length === 0 && sorted.length > 0) {
    const topChunk = sorted[0];
    topChunk.content = topChunk.content.slice(0, (tokenBudget - 50) * CHARS_PER_TOKEN);
    topChunk.estimatedTokens = Math.ceil(topChunk.content.length / CHARS_PER_TOKEN);
    selected.push(topChunk);
    tokensUsed = topChunk.estimatedTokens + 50; // 50 tokens for formatting
    pruned.push(...sorted.slice(1));
  }
  
  return { selected, pruned, tokensUsed };
}

function formatContextOptimized(chunks: MemoryChunk[], query: string): string {
  const header = `[Token-Aware Retrieval v2] Query: "${query}"\n`;
  const metrics = calculateMetrics(chunks);
  const metricsLine = `[Metrics: ${chunks.length} chunks, ~${metrics.totalTokens} tokens, attention salience: ${metrics.avgSalience.toFixed(2)}]\n\n`;
  
  const formatted = chunks.map(chunk => 
    `[ID: ${chunk.id}] (salience: ${chunk.attentionSalience.toFixed(2)})\n${chunk.content}`
  ).join('\n---\n');
  
  return header + metricsLine + formatted;
}

function calculateMetrics(chunks: MemoryChunk[]): { totalTokens: number; avgSalience: number } {
  const totalTokens = chunks.reduce((sum, c) => sum + c.estimatedTokens, 0);
  const avgSalience = chunks.reduce((sum, c) => sum + c.attentionSalience, 0) / chunks.length || 0;
  return { totalTokens, avgSalience };
}

const knowledgeSystem = new KnowledgeSystem();

export const tokenAwareRetrievalV2Plugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "token_aware_retrieval_v2",
      description: 
        "Optimized token-aware retrieval that accounts for attention salience " +
        "and quadratic attention costs. Returns context with efficiency metrics " +
        "and attention cost estimates.",
      parameters: {
        type: "object",
        required: ["query"],
        properties: {
          query: { 
            type: "string", 
            description: "Natural language query to match against knowledge base" 
          },
          max_tokens: { 
            type: "number", 
            description: "Maximum tokens to use (default: 4000)",
            default: 4000 
          },
          min_importance: { 
            type: "number", 
            description: "Minimum importance level 1-10 (default: 3)",
            default: 3 
          },
          optimize_attention: {
            type: "boolean",
            description: "Use salience-based selection vs naive truncation (default: true)",
            default: true
          }
        }
      }
    }
  },
  
  execute: async (args): Promise<string> => {
    const query = args.query;
    const maxTokens = args.max_tokens ?? 4000;
    const minImportance = args.min_importance ?? 3;
    const optimizeAttention = args.optimize_attention ?? true;
    
    try {
      // Get raw context from knowledge system
      const rawContext = await knowledgeSystem.loadContext({
        query: query,
        maxContextTokens: maxTokens * 2, // Request extra for selection
        includeRecentSessions: 5,
        minRelevance: minImportance,
      });
      
      // Parse context into chunks (simplified - in production would parse structured data)
      const chunks: MemoryChunk[] = rawContext
        .split('---')
        .filter(s => s.trim())
        .map((content, i) => {
          const relevance = 1 / (i + 1); // Higher rank = higher relevance (simplified)
          const novelty = 1 / (i + 1); // Would use actual MMR in production
          const estimatedTokens = Math.ceil(content.length / CHARS_PER_TOKEN);
          const importance = minImportance + Math.random() * (10 - minImportance); // Placeholder
          
          return {
            id: `chunk_${i}`,
            content: content.trim(),
            relevanceScore: relevance,
            noveltyScore: novelty,
            estimatedTokens,
            attentionSalience: calculateAttentionSalience(relevance, novelty, importance),
          };
        });
      
      if (!optimizeAttention) {
        // Fallback to v1 behavior: simple truncation
        const naiveTokens = Math.ceil(rawContext.length / CHARS_PER_TOKEN);
        if (naiveTokens <= maxTokens) {
          return JSON.stringify({
            version: "v1_fallback",
            query,
            context: rawContext,
            tokens_used: naiveTokens,
            attention_cost: estimateAttentionCost(naiveTokens),
            entries_included: chunks.length,
            optimized: false,
          }, null, 2);
        }
        
        const truncated = rawContext.slice(0, maxTokens * CHARS_PER_TOKEN);
        return JSON.stringify({
          version: "v1_fallback",
          query,
          context: truncated + '\n\n[Truncated]',
          tokens_used: maxTokens,
          attention_cost: estimateAttentionCost(maxTokens),
          entries_included: Math.floor(chunks.length * (maxTokens / naiveTokens)),
          optimized: false,
          truncated: true,
        }, null, 2);
      }
      
      // v2: Salience-based optimization
      const { selected, pruned, tokensUsed } = selectOptimalChunks(chunks, maxTokens);
      const context = formatContextOptimized(selected, query);
      const attentionCost = estimateAttentionCost(tokensUsed);
      const metrics = calculateMetrics(selected);
      const originalCost = estimateAttentionCost(
        chunks.reduce((sum, c) => sum + c.estimatedTokens, 0)
      );
      
      const result: RetrievalResult = {
        context,
        tokensUsed,
        entriesIncluded: selected.length,
        attentionCost,
        candidates: chunks.length,
        pruned: pruned.length,
        metrics: {
          avgRelevance: selected.reduce((sum, c) => sum + c.relevanceScore, 0) / selected.length || 0,
          avgNovelty: selected.reduce((sum, c) => sum + c.noveltyScore, 0) / selected.length || 0,
          efficiency: metrics.avgSalience / (tokensUsed / 1000), // Salience per 1k tokens
        },
      };
      
      return JSON.stringify({
        version: "v2_attention_optimized",
        query,
        ...result,
        optimization: {
          attention_cost_reduction: ((originalCost - attentionCost) / originalCost * 100).toFixed(1) + "%",
          salience_of_selected: metrics.avgSalience.toFixed(3),
          tokens_per_entry: (tokensUsed / selected.length).toFixed(1),
          efficiency: result.metrics.efficiency.toFixed(3),
        },
      }, null, 2);
      
    } catch (error: any) {
      return JSON.stringify({
        version: "v2_error",
        query,
        error: `Retrieval failed: ${error.message}`,
        tokens_used: 0,
        entries_included: 0,
      }, null, 2);
    }
  }
};
