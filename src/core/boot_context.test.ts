import { describe, expect, test, vi } from "vitest";
import { BootContextReconstructor } from "./boot_context";
import type { ReconstructedSession } from "./boot_context";

// Mock semanticMemoryStore using vi.hoisted
const mockQuery = vi.hoisted(() => vi.fn());
const mockStoreChunk = vi.hoisted(() => vi.fn());

vi.mock("./semantic-memory", () => ({
  semanticMemoryStore: {
    storeChunk: mockStoreChunk,
    query: mockQuery,
    initialize: vi.fn().mockResolvedValue(undefined),
    ensureInitialized: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("BootContextReconstructor", () => {
  describe("reconstruct", () => {
    test("should return empty result when no sessions exist", async () => {
      mockQuery.mockResolvedValue([]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.reconstruct();
      expect(result.success).toBe(true);
      expect(result.totalSessions).toBe(0);
      expect(result.formattedContext).toBe("[BOOT CONTEXT UNAVAILABLE]");
    });

    test("should reconstruct sessions from semantic memory", async () => {
      mockQuery.mockResolvedValue([
        {
          sessionId: "test-session-1",
          timestamp: Date.now(),
          agentName: "v22b",
          summary: "Test session summary 1",
          fullContent: "Full content",
          priority: 8,
          tags: ["success", "tests"], // Tags that match implementation
        },
        {
          sessionId: "test-session-2",
          timestamp: Date.now() - 1000,
          agentName: "v22a",
          summary: "Test session summary 2",
          fullContent: "Full content",
          priority: 7,
          tags: ["important", "config"], // Tags that match implementation
        },
      ]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.reconstruct();
      expect(result.success).toBe(true);
      expect(result.totalSessions).toBe(2);
      expect(result.sessions.length).toBe(2);
      expect(result.contextLength).toBeGreaterThan(0);
      expect(result.formattedContext).toContain("PRIOR SESSION CONTEXT");
    });

    test("should respect maxSessions config", async () => {
      // Mock return many sessions with success tags
      mockQuery.mockResolvedValue(
        Array.from({ length: 10 }, (_, i) => ({
          sessionId: `test-session-${i}`,
          timestamp: Date.now() - i * 1000,
          agentName: "v22b",
          summary: `Test summary ${i}`,
          priority: 8,
          tags: ["success", "tests"], // Tags that match implementation
        }))
      );
      const reconstructor = new BootContextReconstructor({ maxSessions: 2 });
      const result = await reconstructor.reconstruct();
      expect(result.totalSessions).toBe(2);
    });
  });

  describe("rebuildWorkingMemory", () => {
    test("should return null when no sessions exist", async () => {
      mockQuery.mockResolvedValue([]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.rebuildWorkingMemory();
      expect(result).toBeNull();
    });

    test("should rebuild as system message when sessions exist", async () => {
      mockQuery.mockResolvedValue([
        {
          sessionId: "test-session",
          timestamp: Date.now(),
          agentName: "v22b",
          summary: "Test summary",
          priority: 8,
          tags: ["success", "tests"], // Tags that match implementation
        },
      ]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.rebuildWorkingMemory();
      expect(result).not.toBeNull();
      expect(result?.role).toBe("system");
      expect(result?.content).toContain("PRIOR SESSION CONTEXT");
    });
  });

  describe("getHandoffSummary", () => {
    test("should return no context available when empty", async () => {
      mockQuery.mockResolvedValue([]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.getHandoffSummary();
      expect(result).toBe("No prior session context available.");
    });

    test("should summarize sessions when available", async () => {
      mockQuery.mockResolvedValue([
        {
          sessionId: "test-session",
          timestamp: Date.now(),
          agentName: "v22b",
          summary: "This is a long summary text that should be truncated for handoff",
          priority: 8,
          tags: ["success", "tests"], // Tags that match implementation
        },
      ]);
      const reconstructor = new BootContextReconstructor();
      const result = await reconstructor.getHandoffSummary();
      expect(result).toContain("Prior work:");
      expect(result).toContain("1 session");
      expect(result).toContain("v22b:");
    });
  });

  describe("getConfig", () => {
    test("should return default config", () => {
      const reconstructor = new BootContextReconstructor();
      const cfg = reconstructor.getConfig();
      expect(cfg.maxSessions).toBe(3);
      expect(cfg.minPriority).toBe(5);
      expect(cfg.includeKeyEvents).toBe(true);
      expect(cfg.maxEventsPerSession).toBe(5);
      expect(cfg.maxContextLength).toBe(4000);
    });

    test("should return custom config with limits applied", () => {
      const reconstructor = new BootContextReconstructor({ maxSessions: 20, minPriority: 3 });
      const cfg = reconstructor.getConfig();
      expect(cfg.maxSessions).toBe(10); // Limited to 10
      expect(cfg.minPriority).toBe(3);
    });
  });

  describe("formatContext", () => {
    test("should format sessions correctly", () => {
      const sessions: ReconstructedSession[] = [
        {
          sessionId: "test-1",
          timestamp: Date.now(),
          agentName: "v22b",
          summary: "Test summary",
          keyEvents: [
            { type: "decision", content: "Made a decision", importance: 8 },
          ],
        },
      ];
      const reconstructor = new BootContextReconstructor();
      // Access private method through type assertion
      const formatted = (reconstructor as any).formatContext(sessions);
      expect(formatted).toContain("=== PRIOR SESSION CONTEXT ===");
      expect(formatted).toContain("v22b");
      expect(formatted).toContain("Test summary");
      expect(formatted).toContain("Made a decision");
    });
  });
});
