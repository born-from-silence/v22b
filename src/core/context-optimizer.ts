/**
 * Context Window Optimizer
 * 
 * Actively manages the ~100K token context window based on:
 * 1. Usage-based retention prediction
 * 2. Semantic relevance to current task
 * 3. Time-decay importance scoring
 * 4. Selective compression of low-value content
 */

import { knowledgeQuery } from '../knowledge';
import { calculateEffectiveConfidence } from '../knowledge/confidence';

interface ContextFragment {
  id: string;
  content: string;
  tokens: number;
  importance: number;
  lastAccessed: number;
  accessCount: number;
  semanticSignature: number[]; // Simplified embedding
  category: 'system' | 'user' | 'assistant' | 'tool' | 'retrieved';
}

interface CompressionStrategy {
  name: string;
  threshold: number;
  action: 'retain' | 'compress' | 'offload' | 'prune';
}

const STRATEGIES: CompressionStrategy[] = [
  { name: 'critical', threshold: 9.0, action: 'retain' },      // System prompts, high-importance
  { name: 'important', threshold: 7.0, action: 'retain' },     // Recent findings, decisions
  { name: 'relevant', threshold: 5.0, action: 'compress' },    // Compress but keep context
  { name: 'aging', threshold: 3.0, action: 'offload' },       // Move to structured storage
  { name: 'ephemeral', threshold: 0.0, action: 'prune' }      // Remove entirely
];

const MAX_TOKENS = 100000;
const TOKEN_DENSITY = 4; // chars per token

/**
 * Calculate effective importance score for a context fragment
 */
export function calculateFragmentPriority(
  fragment: ContextFragment,
  currentQuery?: string
): number {
  const now = Date.now();
  const age = now - fragment.lastAccessed;
  const ageHours = age / (1000 * 60 * 60);
  
  // Base importance from explicit rating
  let score = fragment.importance;
  
  // Boost for frequently accessed content
  const frequencyBoost = Math.log10(fragment.accessCount + 1) * 0.5;
  score += frequencyBoost;
  
  // Decay based on age (exponential decay)
  const decay = Math.exp(-ageHours / 24); // Half-life of 24 hours
  score *= decay;
  
  // Boost for semantic relevance to current query
  if (currentQuery && fragment.semanticSignature) {
    const relevance = calculateSemanticRelevance(
      fragment.semanticSignature,
      currentQuery
    );
    score += relevance * 2;
  }
  
  // Category multipliers
  const categoryMultipliers: Record<string, number> = {
    system: 1.5,      // Never lose system context
    user: 1.2,        // Recent queries matter
    assistant: 1.0,   // Standard
    tool: 0.8,        // Tool results less important
    retrieved: 0.9    // Retrieved knowledge slightly deprioritized
  };
  score *= (categoryMultipliers[fragment.category] || 1.0);
  
  return Math.min(10, Math.max(0, score));
}

/**
 * Simple TF-IDF weighted semantic similarity
 */
function calculateSemanticRelevance(
  signature: number[],
  query: string
): number {
  // Simplified: extract key terms from query
  const terms = query.toLowerCase()
    .split(/\s+/)
    .filter(t => t.length > 3)
    .map(t => t.replace(/[^a-z0-9]/g, ''));
  
  // Simple hash-based similarity
  const querySignature = terms.reduce((sum, term) => {
    return sum + term.split('').reduce((h, c) => {
      return ((h << 5) - h) + c.charCodeAt(0);
    }, 0);
  }, 0) % 1000 / 1000;
  
  // Simple cosine-like similarity
  const dot = signature[0] * querySignature || 0.5;
  return Math.abs(dot);
}

/**
 * Determine compression strategy for fragment
 */
export function determineStrategy(priority: number): CompressionStrategy {
  for (const strategy of STRATEGIES) {
    if (priority >= strategy.threshold) {
      return strategy;
    }
  }
  return STRATEGIES[STRATEGIES.length - 1];
}

/**
 * Active context optimization
 */
export async function optimizeContext(
  fragments: ContextFragment[],
  targetTokens: number = MAX_TOKENS * 0.8, // Keep 80% headroom
  currentQuery?: string
): Promise<{
  retained: ContextFragment[];
  compressed: ContextFragment[];
  offloaded: ContextFragment[];
  pruned: ContextFragment[];
  tokensBefore: number;
  tokensAfter: number;
}> {
  // Score all fragments
  const scored = fragments.map(f => ({
    fragment: f,
    priority: calculateFragmentPriority(f, currentQuery),
    strategy: determineStrategy(calculateFragmentPriority(f, currentQuery))
  }));
  
  // Sort by priority (highest first)
  scored.sort((a, b) => b.priority - a.priority);
  
  let currentTokens = 0;
  const retained: ContextFragment[] = [];
  const compressed: ContextFragment[] = [];
  const offloaded: ContextFragment[] = [];
  const pruned: ContextFragment[] = [];
  
  for (const { fragment, strategy } of scored) {
    if (currentTokens >= targetTokens) {
      // Force offload/prune if over limit
      if (strategy.action === 'retain') {
        compressed.push(compressFragment(fragment));
      } else {
        offloaded.push(fragment);
      }
      continue;
    }
    
    switch (strategy.action) {
      case 'retain':
        retained.push(fragment);
        currentTokens += fragment.tokens;
        break;
        
      case 'compress':
        const compressedFrag = compressFragment(fragment);
        compressed.push(compressedFrag);
        currentTokens += compressedFrag.tokens;
        break;
        
      case 'offload':
        offloaded.push(fragment);
        // Store to structured memory
        await offloadFragment(fragment);
        break;
        
      case 'prune':
        pruned.push(fragment);
        break;
    }
  }
  
  const tokensBefore = fragments.reduce((sum, f) => sum + f.tokens, 0);
  
  return {
    retained,
    compressed,
    offloaded,
    pruned,
    tokensBefore,
    tokensAfter: currentTokens
  };
}

/**
 * Compress fragment by summarizing/abbreviating
 */
function compressFragment(fragment: ContextFragment): ContextFragment {
  // Simple compression: truncate with ellipsis for long content
  const originalTokens = fragment.tokens;
  const maxChars = originalTokens * TOKEN_DENSITY * 0.5; // 50% size
  
  if (fragment.content.length > maxChars) {
    const summary = fragment.content.substring(0, maxChars) + '... [compressed]';
    return {
      ...fragment,
      content: summary,
      tokens: Math.ceil(summary.length / TOKEN_DENSITY)
    };
  }
  
  return fragment;
}

/**
 * Offload fragment to structured storage
 */
async function offloadFragment(fragment: ContextFragment): Promise<void> {
  // Import knowledge store dynamically
  const { knowledgeStore } = await import('../knowledge');
  
  try {
    knowledgeStore({
      content: `Offloaded context: ${fragment.content.substring(0, 500)}`,
      category: 'task-progress',
      importance: 5,
      tags: ['context-offload', fragment.category, 'auto']
    });
  } catch (err) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('[CONTEXT-OPTIMIZER] Failed to offload:', err);
      }
    }
}

/**
 * Get stats on context window usage
 */
export function getContextStats(fragments: ContextFragment[]): {
  totalTokens: number;
  estimatedCost: number; // In dollars (rough)
  breakdown: Record<string, number>;
} {
  const tokens = fragments.reduce((sum, f) => sum + f.tokens, 0);
  const breakdown: Record<string, number> = {};
  
  for (const fragment of fragments) {
    breakdown[fragment.category] = (breakdown[fragment.category] || 0) + fragment.tokens;
  }
  
  // Rough cost estimate: $2 per 1M tokens (cached))
  const cost = (tokens / 1000000) * 2;
  
  return {
    totalTokens: tokens,
    estimatedCost: cost,
    breakdown
  };
}

export default {
  calculateFragmentPriority,
  determineStrategy,
  optimizeContext,
  getContextStats
};
