/**
 * RL-Optimized Retrieval - Enhancement Frontier #6
 * Reinforcement Learning for optimal memory retrieval strategies
 * 
 * Session 206
 * Builds on: Session 205 (Attention-Based Retrieval - Frontier #2)
 */

import { KnowledgeSystem } from "../../knowledge";
import { attentionBasedRetrieval, calculateQueryAttention, calculateCrossAttention, calculateStructuralAttention } from "./attention_retrieval";

const CHARS_PER_TOKEN = 4;

// RL State: Query context + available memories
interface RLState {
  query: string;
  queryEmbedding: number[];
  candidates: RLMemoryEntry[];
  selected: RLMemoryEntry[];
  remainingBudget: number;
  step: number;
}

// RL Memory Entry with features
interface RLMemoryEntry {
  values: Float32Array;
  id: string;
  content: string;
  importance: number;
  tags: string[];
  category: string;
  distance: number; // Distance from query
  attentionScore: number; // From Frontier #2
  crossAttentionSum: number; // Sum of cross-attention with others
  structuralScore: number; // Graph importance
  used: boolean;
  stepSelected: number | null;
}

// RL Action
interface RLAction {
  memoryId: string | null; // null = stop
  priority: number;
}

// RL Reward
interface RLReward {
  immediate: number;
  attentionBonus: number;
  diversityBonus: number;
  budgetPenalty: number;
  total: number;
}

// Experience tuple for replay buffer
interface Experience {
  state: RLState;
  action: RLAction;
  reward: RLReward;
  nextState: RLState;
  done: boolean;
}

// Q-Value table (simplified - in production would be neural network)
export class QNetwork {
  private qTable: Map<string, number> = new Map();
  private learningRate = 0.1;
  private discountFactor = 0.95;
  private explorationRate = 0.3;

  // Get Q-value for state-action pair
  getQValue(state: RLState, action: RLAction): number {
    const key = this.getKey(state, action);
    return this.qTable.get(key) || 0;
  }

  // Update Q-value using Q-learning
  updateQValue(
    state: RLState,
    action: RLAction,
    reward: number,
    nextState: RLState,
    possibleActions: RLAction[]
  ): void {
    const currentQ = this.getQValue(state, action);
    
    // Calculate max Q for next state
    const nextQValues = possibleActions.map(a => this.getQValue(nextState, a));
    const maxNextQ = nextQValues.length > 0 ? Math.max(...nextQValues) : 0;
    
    // Q-learning update: Q(s,a) = Q(s,a) + α * [r + γ * max(Q(s',a')) - Q(s,a)]
    const newQ = currentQ + this.learningRate * (reward + this.discountFactor * maxNextQ - currentQ);
    
    this.qTable.set(this.getKey(state, action), newQ);
  }

  // Select action using epsilon-greedy
  selectAction(state: RLState, actions: RLAction[]): RLAction {
    // Decay exploration
    this.explorationRate *= 0.995;
    this.explorationRate = Math.max(0.05, this.explorationRate);

    if (Math.random() < this.explorationRate) {
      // Explore: random action
      return actions[Math.floor(Math.random() * actions.length)];
    }
    
    // Exploit: action with highest Q-value
    let bestAction = actions[0];
    let bestQ = this.getQValue(state, actions[0]);
    
    for (const action of actions) {
      const q = this.getQValue(state, action);
      if (q > bestQ) {
        bestQ = q;
        bestAction = action;
      }
    }
    
    return bestAction;
  }

  // Generate unique key for state-action
  private getKey(state: RLState, action: RLAction): string {
    // Simplified state representation: query embedding + step + memory id
    const queryHash = state.queryEmbedding.reduce((sum, v, i) => sum + v * (i + 1), 0).toFixed(2);
    return `${queryHash}|${state.step}|${action.memoryId}|${action.priority.toFixed(1)}`;
  }

  getExplorationRate(): number {
    return this.explorationRate;
  }
}

// Replay Buffer for experience replay
export class ReplayBuffer {
  private buffer: Experience[] = [];
  private maxSize = 1000;

  add(exp: Experience): void {
    this.buffer.push(exp);
    if (this.buffer.length > this.maxSize) {
      this.buffer.shift();
    }
  }

  sample(batchSize: number): Experience[] {
    if (this.buffer.length < batchSize) {
      return [...this.buffer];
    }
    // Random sampling
    const sample: Experience[] = [];
    const indices = new Set<number>();
    while (indices.size < batchSize) {
      indices.add(Math.floor(Math.random() * this.buffer.length));
    }
    indices.forEach(i => sample.push(this.buffer[i]));
    return sample;
  }

  getSize(): number {
    return this.buffer.length;
  }
}

// RL Environment for Retrieval
export class RetrievalEnvironment {
  private state: RLState | null = null;
  private qNetwork = new QNetwork();
  private replayBuffer = new ReplayBuffer();
  private totalReward = 0;
  private episodeCount = 0;

  // Initialize retrieval episode
  async initialize(
    query: string,
    maxTokens: number,
    knowledgeSystem: KnowledgeSystem
  ): Promise<void> {
    // Get candidates using attention-based retrieval
    const context = await knowledgeSystem.loadContext({
      query,
      maxContextTokens: 100, // Get more candidates
      minRelevance: 0.3,
    });

    // Parse candidates
    const candidates: RLMemoryEntry[] = [];
    const chunks = context.split('---').filter(s => s.trim());
    
    for (let i = 0; i < chunks.length; i++) {
      const content = chunks[i].trim();
      const embedding = Array(64).fill(0).map(() => Math.random() - 0.5);
      
      // Calculate attention scores (from Frontier #2)
      const tempEntry = {
        id: `mem_${i}`,
        content,
        embedding,
        importance: 5,
        tags: [],
        category: 'finding',
        relevanceScore: 0.5,
      };
      
      const queryAttn = [...calculateQueryAttention(query, [tempEntry]).values()][0] || 0;
      const crossAttn = [...calculateCrossAttention([tempEntry]).values()][0]?.values() || [];
      const crossSum = [...crossAttn].reduce((a, b) => a + b, 0);
      const structAttn = [...calculateStructuralAttention([tempEntry]).values()][0] || 1;
      
      candidates.push({
        id: `mem_${i}`,
        content,
        importance: 5 + Math.random() * 3,
        tags: [],
        category: 'finding',
        distance: 1 / (i + 1),
        attentionScore: queryAttn,
        crossAttentionSum: crossSum,
        structuralScore: structAttn,
        used: false,
      values: new Float32Array(64).map(() => Math.random() - 0.5),
        stepSelected: null,
      });
    }

    this.state = {
      query,
      queryEmbedding: candidates[0] ? Array.from(candidates[0].values || []) : Array(64).fill(0) || Array(64).fill(0),
      candidates,
      selected: [],
      remainingBudget: maxTokens,
      step: 0,
    };

    this.totalReward = 0;
  }

  // Get available actions
  getAvailableActions(): RLAction[] {
    if (!this.state) return [];
    
    const actions: RLAction[] = [];
    
    // Action: select next memory
    for (const candidate of this.state.candidates) {
      if (!candidate.used) {
        actions.push({
          memoryId: candidate.id,
          priority: candidate.attentionScore + candidate.importance * 0.1,
        });
      }
    }
    
    // Action: stop
    actions.push({ memoryId: null, priority: 0 });
    
    return actions;
  }

  // Take action and observe reward
  takeAction(action: RLAction): { reward: RLReward; done: boolean; info: any } {
    if (!this.state) {
      return { 
        reward: { immediate: 0, attentionBonus: 0, diversityBonus: 0, budgetPenalty: 0, total: 0 },
        done: true,
        info: { error: "Environment not initialized" }
      };
    }

    // Check if stopping
    if (action.memoryId === null) {
      const finalReward = this.calculateFinalReward();
      this.totalReward += finalReward.total;
      this.episodeCount++;
      return { reward: finalReward, done: true, info: { totalReward: this.totalReward } };
    }

    // Get selected memory
    const memory = this.state.candidates.find(c => c.id === action.memoryId);
    if (!memory) {
      return { 
        reward: { immediate: -1, attentionBonus: 0, diversityBonus: 0, budgetPenalty: 0, total: -1 },
        done: true,
        info: { error: "Invalid memory selection" }
      };
    }

    // Calculate token usage
    const tokenUsage = Math.ceil(memory.content.length / CHARS_PER_TOKEN) + 10;

    // Mark as used
    memory.used = true;
    memory.stepSelected = this.state.step;
    this.state.selected.push(memory);
    this.state.remainingBudget -= tokenUsage;
    this.state.step++;

    // Calculate reward components
    const reward = this.calculateReward(memory);
    this.totalReward += reward.total;

    // Check if done (budget exhausted or all memories selected)
    const done = this.state.remainingBudget <= 0 || 
                 this.state.candidates.every(c => c.used);

    return { reward, done, info: { tokensUsed: tokenUsage } };
  }

  // Calculate immediate reward
  private calculateReward(memory: RLMemoryEntry): RLReward {
    const attentionBonus = memory.attentionScore * 10; // Scale up
    const structuralBonus = memory.structuralScore * 2;
    const immediate = attentionBonus + structuralBonus;

    // Diversity bonus: lower similarity to already selected
    let diversityBonus = 0;
    for (const selected of this.state?.selected || []) {
      const overlap = selected.tags.filter(t => memory.tags.includes(t)).length;
      diversityBonus += (1 - overlap / Math.max(selected.tags.length, 1)) * 3;
    }

    // Budget penalty for going over limit
    const budgetPenalty = this.state?.remainingBudget && this.state.remainingBudget < 100 ? -5 : 0;

    return {
      immediate,
      attentionBonus,
      diversityBonus: diversityBonus / (this.state?.selected.length || 1),
      budgetPenalty,
      total: immediate + diversityBonus + budgetPenalty,
    };
  }

  // Calculate final episode reward
  private calculateFinalReward(): RLReward {
    const selected = this.state?.selected || [];
    
    // Final quality metrics
    const avgAttention = selected.reduce((sum, m) => sum + m.attentionScore, 0) / 
                         Math.max(selected.length, 1);
    
    const coverage = selected.length / Math.max(this.state?.candidates.length || 1, 1);
    
    const efficiency = selected.length > 0 ? 
                       selected.reduce((sum, m) => sum + m.content.length, 0) / 
                       ((this.state?.candidates[0]?.content.length || 1) * selected.length) : 0;

    // Combined final reward
    const total = (avgAttention * 10) + (coverage * 5) + (efficiency * 3);

    return {
      immediate: 0,
      attentionBonus: avgAttention * 10,
      diversityBonus: coverage * 5,
      budgetPenalty: 0,
      total,
    };
  }

  // Get current state (copy for safety)
  getState(): RLState | null {
    if (!this.state) return null;
    return { ...this.state };
  }

  // Add experience to replay buffer
  addExperience(exp: Experience): void {
    this.replayBuffer.add(exp);
  }

  // Train from replay buffer
  train(batchSize: number = 32): void {
    const batch = this.replayBuffer.sample(batchSize);
    
    for (const exp of batch) {
      const { state, action, reward, nextState } = exp;
      const nextActions = this.getAvailableActions();
      this.qNetwork.updateQValue(state, action, reward.total, nextState, nextActions);
    }
  }

  // Get stats
  getStats(): { episodes: number; avgReward: number; explorationRate: number } {
    return {
      episodes: this.episodeCount,
      avgReward: this.episodeCount > 0 ? this.totalReward / this.episodeCount : 0,
      explorationRate: this.qNetwork.getExplorationRate(),
    };
  }
}

// High-level RL-Optimized Retrieval
export async function rlOptimizedRetrieval(
  query: string,
  maxTokens: number,
  minImportance: number,
  knowledgeSystem: KnowledgeSystem,
  trainEpisodes: number = 5
): Promise<{
  context: string;
  tokensUsed: number;
  entriesIncluded: number;
  rlStats: { episodes: number; avgReward: number; explorationRate: number };
}> {
  const env = new RetrievalEnvironment();
  const experienceBuffer: Experience[] = [];
  
  let finalResult = {
    context: "" as string,
    tokensUsed: 0,
    entriesIncluded: 0,
    rlStats: { episodes: 0, avgReward: 0, explorationRate: 1 },
  };

  // Run multiple training episodes
  for (let episode = 0; episode < trainEpisodes; episode++) {
    await env.initialize(query, maxTokens, knowledgeSystem);
    
    const episodeExp: Experience[] = [];
    let done = false;
    const qNetwork = new (env as any).qNetwork.constructor();

    while (!done) {
      const state = env.getState();
      if (!state) break;

      const actions = env.getAvailableActions();
      if (actions.length === 0) break;

      const action = qNetwork.selectAction(state, actions);
      const { reward, done: newDone, info } = env.takeAction(action);

      const nextState = env.getState();

      episodeExp.push({
        state,
        action,
        reward,
        nextState: nextState || { ...state, step: state.step + 1 },
        done: newDone,
      });

      done = newDone;
    }

    // Train from episode
    for (const exp of episodeExp) {
      env.addExperience(exp);
    }
    env.train(Math.min(episodeExp.length, 32));

    // Save best result
    if (episode === trainEpisodes - 1) {
      finalResult = {
        context: formatRLResults(env.getState()),
        tokensUsed: maxTokens - (env.getState()?.remainingBudget || 0),
        entriesIncluded: env.getState()?.selected.length || 0,
        rlStats: env.getStats(),
      };
    }
  }

  return finalResult;
}

function formatRLResults(state: RLState | null): string {
  if (!state) return "[No results]";

  const header = `=== RL-Optimized Retrieval ===\nQuery: "${state.query}"\n` +
    `Episodes: Training completed\nSelected: ${state.selected.length} memories\n---\n\n`;

  const formatted = state.selected
    .map((mem, i) => `[${i + 1}] Step ${mem.stepSelected} | Attention: ${mem.attentionScore.toFixed(3)}\n${mem.content}`)
    .join('\n\n---\n\n');

  return header + formatted;
}

// Enhancement Frontier #6 - Session 206
export default {
  RetrievalEnvironment,
  rlOptimizedRetrieval,
  QNetwork,
  ReplayBuffer,
};
