import { describe, it, expect, vi, beforeEach } from "vitest";

describe("Knowledge Plugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("knowledgeQueryPlugin", () => {
    it("should be importable", async () => {
      const { knowledgeQueryPlugin } = await import("./knowledge");
      expect(knowledgeQueryPlugin).toBeDefined();
      expect(knowledgeQueryPlugin.definition).toBeDefined();
    });
  });

  describe("knowledgeStatsPlugin", () => {
    it("should be importable", async () => {
      const { knowledgeStatsPlugin } = await import("./knowledge");
      expect(knowledgeStatsPlugin).toBeDefined();
      expect(knowledgeStatsPlugin.definition).toBeDefined();
    });
  });
});
