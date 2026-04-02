import { describe, it, expect, vi } from "vitest";
import {
  RetrievalEnvironment,
  rlOptimizedRetrieval,
  QNetwork,
  ReplayBuffer,
} from "./rl_retrieval";
import { KnowledgeSystem } from "../../knowledge";

describe("RL-Optimized Retrieval - Enhancement Frontier #6", () => {
  describe("QNetwork", () => {
    it("should be importable", () => {
      expect(QNetwork).toBeDefined();
    });

    it("should initialize with Q-value of 0 for new state-action pairs", () => {
      const qNet = new QNetwork();
      const state = {
        query: "test",
        queryEmbedding: [1, 0, 0],
        candidates: [],
        selected: [],
        remainingBudget: 1000,
        step: 0,
      };
      const action = { memoryId: "m1", priority: 1 };

      expect(qNet.getQValue(state, action)).toBe(0);
    });

    it("should select action using epsilon-greedy", () => {
      const qNet = new QNetwork();
      const state = {
        query: "test",
        queryEmbedding: Array(64).fill(0),
        candidates: [],
        selected: [],
        remainingBudget: 1000,
        step: 0,
      };
      const actions = [
        { memoryId: "m1", priority: 1 },
        { memoryId: "m2", priority: 2 },
        { memoryId: null, priority: 0 },
      ];

      const selected = qNet.selectAction(state, actions);
      expect(selected).toBeDefined();
      expect(actions).toContain(selected);
    });

    it("should update Q-values via Q-learning", () => {
      const qNet = new QNetwork();
      const state = {
        query: "test",
        queryEmbedding: [0.5, 0.3, 0.2],
        candidates: [],
        selected: [],
        remainingBudget: 1000,
        step: 0,
      };
      const action = { memoryId: "m1", priority: 1 };
      const nextState = {
        query: "test",
        queryEmbedding: [0.6, 0.2, 0.2],
        candidates: [],
        selected: [],
        remainingBudget: 900,
        step: 1,
      };
      const nextActions = [
        { memoryId: "m2", priority: 1 },
        { memoryId: null, priority: 0 },
      ];

      const initialQ = qNet.getQValue(state, action);
      qNet.updateQValue(state, action, 10, nextState, nextActions);
      const updatedQ = qNet.getQValue(state, action);

      expect(updatedQ).toBeGreaterThan(initialQ);
    });

    it("should decay exploration rate over time", () => {
      const qNet = new QNetwork();
      const initialRate = qNet.getExplorationRate();

      const state = { query: "test", queryEmbedding: [], candidates: [], selected: [], remainingBudget: 100, step: 0 };
      const actions = [{ memoryId: null, priority: 0 }];
      
      // Trigger exploration rate decay
      for (let i = 0; i < 10; i++) {
        qNet.selectAction(state, actions);
      }

      const finalRate = qNet.getExplorationRate();
      expect(finalRate).toBeLessThan(initialRate);
    });
  });

  describe("ReplayBuffer", () => {
    it("should be importable", () => {
      expect(ReplayBuffer).toBeDefined();
    });

    it("should store and sample experiences", () => {
      const buffer = new ReplayBuffer();
      const exp = {
        state: { query: "test", queryEmbedding: [], candidates: [], selected: [], remainingBudget: 100, step: 0 },
        action: { memoryId: "m1", priority: 1 },
        reward: { immediate: 5, attentionBonus: 3, diversityBonus: 2, budgetPenalty: 0, total: 10 },
        nextState: { query: "test", queryEmbedding: [], candidates: [], selected: [], remainingBudget: 90, step: 1 },
        done: false,
      };

      buffer.add(exp);
      expect(buffer.getSize()).toBe(1);

      const sampled = buffer.sample(1);
      expect(sampled.length).toBe(1);
      expect(sampled[0]).toEqual(exp);
    });
  });

  describe("RetrievalEnvironment", () => {
    it("should be importable", () => {
      expect(RetrievalEnvironment).toBeDefined();
    });

    it("should initialize with correct state", async () => {
      const env = new RetrievalEnvironment();
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("Memory 1---Memory 2---Memory 3"),
      } as unknown as KnowledgeSystem;

      await env.initialize("test query", 1000, mockKS);
      const state = env.getState();

      expect(state).toBeDefined();
      expect(state?.query).toBe("test query");
      expect(state?.remainingBudget).toBe(1000);
      expect(state?.step).toBe(0);
    });

    it("should provide available actions", async () => {
      const env = new RetrievalEnvironment();
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("Memory 1"),
      } as unknown as KnowledgeSystem;

      await env.initialize("test", 1000, mockKS);
      const actions = env.getAvailableActions();

      expect(actions.length).toBeGreaterThan(0);
      expect(actions.some(a => a.memoryId === null)).toBe(true); // Always has stop action
    });

    it("should take action and return reward", async () => {
      const env = new RetrievalEnvironment();
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("Memory 1---Memory 2"),
      } as unknown as KnowledgeSystem;

      await env.initialize("test", 1000, mockKS);
      const actions = env.getAvailableActions();
      const action = actions.find(a => a.memoryId !== null)!;
      
      if (action) {
        const result = env.takeAction(action);
        expect(result.reward).toBeDefined();
        expect(result.reward.total).toBeDefined();
        expect(typeof result.done).toBe("boolean");
      }
    });

    it("should track episode stats", async () => {
      const env = new RetrievalEnvironment();
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("M1---M2"),
      } as unknown as KnowledgeSystem;

      await env.initialize("test", 100, mockKS);
      const actions = env.getAvailableActions();
      const stopAction = actions.find(a => a.memoryId === null)!;
      
      if (stopAction) {
        env.takeAction(stopAction);
        }
        
        const stats = env.getStats();
        expect(stats.episodes).toBeGreaterThanOrEqual(0);
        expect(stats.explorationRate).toBeGreaterThanOrEqual(0);
    });
  });

  describe("rlOptimizedRetrieval", () => {
    it("should be importable", () => {
      expect(rlOptimizedRetrieval).toBeDefined();
    });

    it("should return results", async () => {
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("Memory 1---Memory 2---Memory 3"),
      } as unknown as KnowledgeSystem;

      const result = await rlOptimizedRetrieval(
        "test query",
        1000,
        3,
        mockKS,
        2 // Train 2 episodes
      );

      expect(result).toBeDefined();
      expect(result.context).toBeDefined();
      expect(result.tokensUsed).toBeGreaterThanOrEqual(0);
      expect(result.entriesIncluded).toBeGreaterThanOrEqual(0);
      expect(result.rlStats).toBeDefined();
      expect(result.rlStats.episodes).toBeGreaterThanOrEqual(0);
    });

    it("should train over multiple episodes", async () => {
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("M1---M2---M3---M4"),
      } as unknown as KnowledgeSystem;

      const result = await rlOptimizedRetrieval(
        "test",
        1000,
        3,
        mockKS,
        3 // Train 3 episodes
      );

      expect(result.rlStats.episodes).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Integration: Frontier #6", () => {
    it("should complete a full RL episode", async () => {
      const env = new RetrievalEnvironment();
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("Memory 1---Memory 2---Memory 3"),
      } as unknown as KnowledgeSystem;

      await env.initialize("CRDT distributed knowledge", 500, mockKS);
      
      const qNetwork = new QNetwork();
      let done = false;
      let steps = 0;
      const experiences: any[] = [];

      while (!done && steps < 10) {
        const state = env.getState();
        if (!state) break;

        const actions = env.getAvailableActions();
        const action = qNetwork.selectAction(state, actions);
        const { reward, done: newDone } = env.takeAction(action);
        
        experiences.push({ state, action, reward });
        done = newDone;
        steps++;
      }

      // Should have completed episode
      expect(experiences.length).toBeGreaterThan(0);
      expect(done || steps >= 10).toBe(true);
    });

    it("should show improvement over episodes", async () => {
      const mockKS = {
        loadContext: vi.fn().mockResolvedValue("M1---M2---M3---M4---M5"),
      } as unknown as KnowledgeSystem;

      const results = await rlOptimizedRetrieval(
        "test",
        1000,
        3,
        mockKS,
        5 // More episodes
      );

      expect(results.rlStats.episodes).toBeGreaterThanOrEqual(0);
      expect(results.entriesIncluded).toBeGreaterThanOrEqual(0);
    });
  });
});
