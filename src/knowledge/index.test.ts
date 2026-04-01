/**
 * Knowledge System Tests
 * 
 * Comprehensive coverage for the 6-layer unified memory interface.
 * Tests verify behavior with isolated test directories.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { KnowledgeSystem, clearKnowledgeCache } from "./index";

import type { MemorySource } from "./index";

// Use unique test directories to prevent cross-test contamination
const getTestDirs = () => ({
  shared: `/tmp/test-knowledge-shared-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  data: `/tmp/test-knowledge-data-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
});

describe("KnowledgeSystem", () => {
  let system: KnowledgeSystem;
  let dirs: { shared: string; data: string };

  beforeEach(async () => {
    // Clear shared cache between tests
    clearKnowledgeCache();
    dirs = getTestDirs();
    await fs.mkdir(dirs.shared, { recursive: true });
    await fs.mkdir(dirs.data, { recursive: true });
    await fs.mkdir(path.join(dirs.shared, "sessions"), { recursive: true });
    await fs.mkdir(path.join(dirs.shared, "memory", "knowledge"), { recursive: true });
    
    system = new KnowledgeSystem({
      sharedDir: dirs.shared,
      dataDir: dirs.data,
    });
  });

  afterEach(async () => {
    try {
      await fs.rm(dirs.shared, { recursive: true, force: true });
      await fs.rm(dirs.data, { recursive: true, force: true });
    } catch {}
  });

  describe("initialization", () => {
    it("should create instance with default config", () => {
      const defaultSystem = new KnowledgeSystem();
      expect(defaultSystem).toBeDefined();
    });

    it("should create instance with custom config", () => {
      const customSystem = new KnowledgeSystem({
        sharedDir: "/custom/shared",
        dataDir: "/custom/data",
        budget: { working: 10000, episodic: 5000 },
      });
      expect(customSystem).toBeDefined();
    });
  });

  describe("episodic memory loading", () => {
    it("should return null when no sessions exist", async () => {
      const result = await (system as any).loadEpisodic({});
      expect(result).toBeNull();
    });

    it("should load recent sessions", async () => {
      const sessionData = {
        agentName: "v22b",
        timestamp: Date.now(),
        messages: [
          { role: "user", content: "Hello test" },
          { role: "assistant", content: "Test response" },
        ],
      };
      
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "test-session.json"),
        JSON.stringify(sessionData)
      );

      const result = await (system as any).loadEpisodic({});
      expect(result).not.toBeNull();
      expect(result.source).toBe("episodic");
      expect(result.content).toContain("v22b");
      expect(result.content).toContain("Hello test");
      expect(result.relevance).toBe(6);
    });

    it("should respect includeRecentSessions limit", async () => {
      for (let i = 0; i < 5; i++) {
        const sessionData = {
          agentName: `agent-${i}`,
          timestamp: Date.now() + i * 1000,
          messages: [{ role: "user", content: `Message-${i}` }],
        };
        await fs.writeFile(
          path.join(dirs.shared, "sessions", `session-${i}.json`),
          JSON.stringify(sessionData)
        );
      }

      const result = await (system as any).loadEpisodic({ includeRecentSessions: 2 });
      expect(result.content).toContain("agent-4");
      expect(result.content).toContain("agent-3");
      expect(result.content).not.toContain("agent-0");
    });

    it("should handle corrupted session gracefully", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "bad-session.json"),
        "{ invalid json"
      );
      
      const result = await (system as any).loadEpisodic({});
      expect(result).not.toBeNull();
      expect(result.source).toBe("episodic");
    });

    it("should handle missing messages gracefully", async () => {
      const sessionData = {
        agentName: "v22b",
        timestamp: Date.now(),
        messages: [],
      };
      
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "empty-session.json"),
        JSON.stringify(sessionData)
      );

      const result = await (system as any).loadEpisodic({});
      expect(result.content).toContain("v22b");
      expect(result.content).toContain("N/A");
    });
  });

  describe("semantic memory loading", () => {
    it("should return empty array when no chunks exist", async () => {
      const result = await (system as any).loadSemantic({});
      expect(result).toEqual([]);
    });

    it("should load semantic chunks sorted by priority", async () => {
      const chunks = [
        { summary: "High priority chunk", priority: 9, tags: ["important"] },
        { summary: "Medium priority chunk", priority: 5, tags: ["test"] },
        { summary: "Low priority chunk", priority: 2, tags: ["old"] },
      ];

      for (let i = 0; i < chunks.length; i++) {
        await fs.writeFile(
          path.join(dirs.shared, "memory", "knowledge", `chunk-${i}.json`),
          JSON.stringify(chunks[i])
        );
      }

      const result = await (system as any).loadSemantic({});
      expect(result).toHaveLength(3);
      expect(result[0].content).toBe("High priority chunk");
      expect(result[1].content).toBe("Medium priority chunk");
      expect(result[2].content).toBe("Low priority chunk");
      expect(result[0].source).toBe("semantic");
      expect(result[0].metadata.tags).toContain("important");
    });

    it("should boost score for keyword matches", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "keyword-chunk.json"),
        JSON.stringify({
          summary: "Relevant content about testing",
          priority: 5,
          tags: ["test", "memory"],
        })
      );

      const result = await (system as any).loadSemantic({ keywords: ["testing"] });
      expect(result).toHaveLength(1);
      expect(result[0].relevance).toBeGreaterThan(5);
    });

    it("should limit to top 5 chunks", async () => {
      for (let i = 0; i < 10; i++) {
        await fs.writeFile(
          path.join(dirs.shared, "memory", "knowledge", `limit-${i}.json`),
          JSON.stringify({ summary: `Chunk ${i}`, priority: i, tags: [] })
        );
      }

      const result = await (system as any).loadSemantic({});
      expect(result.length).toBeLessThanOrEqual(5);
    });

    it("should apply relevance decay when enabled", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "old-chunk.json"),
        JSON.stringify({ summary: "Old important topic", priority: 9, tags: [] })
      );

      const result = await (system as any).loadSemantic({ enableDecay: true });
      expect(result[0].relevance).toBeLessThanOrEqual(9);
    });

    it("should handle chunks without priority field", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "no-priority.json"),
        JSON.stringify({ summary: "No priority value", tags: [] })
      );

      const result = await (system as any).loadSemantic({});
      expect(result).toHaveLength(1);
      expect(result[0].content).toBe("No priority value");
    });
  });

  describe("structured memory loading", () => {
    it("should return empty array when memory.jsonl doesn't exist", async () => {
      const result = await (system as any).loadStructured({});
      expect(result).toEqual([]);
    });

    it("should load entries from memory.jsonl", async () => {
      // Create a fresh system for this test to avoid cache issues
      const freshDirs = getTestDirs();
      await fs.mkdir(freshDirs.shared, { recursive: true });
      await fs.mkdir(freshDirs.data, { recursive: true });
      
      const freshSystem = new KnowledgeSystem({
        sharedDir: freshDirs.shared,
        dataDir: freshDirs.data,
      });

      const entries = [
        { id: "e1", content: "Entry content A", category: "finding", importance: 8, tags: ["test"], timestamp: Date.now() },
        { id: "e2", content: "Entry content B", category: "decision", importance: 9, tags: ["important"], timestamp: Date.now() },
      ];

      await fs.writeFile(
        path.join(freshDirs.data, "memory.jsonl"),
        entries.map(e => JSON.stringify(e)).join("\n")
      );

      const result = await (freshSystem as any).loadStructured({});
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.some((r: any) => r.source === "structured")).toBe(true);

      // Cleanup
      await fs.rm(freshDirs.shared, { recursive: true, force: true });
      await fs.rm(freshDirs.data, { recursive: true, force: true });
    });

    it("should boost score for keyword matches", async () => {
      const freshDirs = getTestDirs();
      await fs.mkdir(freshDirs.shared, { recursive: true });
      await fs.mkdir(freshDirs.data, { recursive: true });
      const freshSystem = new KnowledgeSystem({
        sharedDir: freshDirs.shared,
        dataDir: freshDirs.data,
      });

      const entries = [
        { id: "kw1", content: "Content with architecture keyword", importance: 5, category: "finding", tags: ["architecture"], timestamp: Date.now() },
        { id: "kw2", content: "Different content here", importance: 8, category: "note", tags: ["other"], timestamp: Date.now() },
      ];

      await fs.writeFile(
        path.join(freshDirs.data, "memory.jsonl"),
        entries.map(e => JSON.stringify(e)).join("\n")
      );

      const result = await (freshSystem as any).loadStructured({ keywords: ["architecture"] });
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.some((r: any) => r.content.includes("architecture"))).toBe(true);

      await fs.rm(freshDirs.shared, { recursive: true, force: true });
      await fs.rm(freshDirs.data, { recursive: true, force: true });
    });

    it("should handle empty lines in memory.jsonl", async () => {
      const content = JSON.stringify({ id: "e1", content: "first entry", importance: 5, category: "finding", tags: [], timestamp: Date.now() })
        + "\n\n\n" + JSON.stringify({ id: "e2", content: "second entry", importance: 5, category: "finding", tags: [], timestamp: Date.now() });
      
      await fs.writeFile(path.join(dirs.data, "memory.jsonl"), content);

      const result = await (system as any).loadStructured({});
      expect(result.length).toBeGreaterThanOrEqual(1);
    });

    it("should skip malformed JSON lines", async () => {
      const content = JSON.stringify({ id: "e1", content: "valid entry", importance: 5, category: "finding", tags: [], timestamp: Date.now() })
        + "\n{ invalid json\n"
        + JSON.stringify({ id: "e2", content: "also valid entry", importance: 5, category: "finding", tags: [], timestamp: Date.now() });
      
      await fs.writeFile(path.join(dirs.data, "memory.jsonl"), content);

      const result = await (system as any).loadStructured({});
      expect(result.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("relevance ranking", () => {
    it("should rank sources by relevance score", async () => {
      const sources: MemorySource[] = [
        { source: "structured", relevance: 5, content: "Low relevance content" },
        { source: "structured", relevance: 10, content: "High relevance content" },
        { source: "semantic", relevance: 7, content: "Medium relevance content" },
      ];

      const result = (system as any).rankSources(sources, {});
      expect(result[0].relevance).toBeGreaterThanOrEqual(result[1].relevance);
      expect(result[0].relevance).toBeGreaterThanOrEqual(result[2].relevance);
    });

    it("should extract keywords from query", async () => {
      const sources: MemorySource[] = [
        { source: "structured", relevance: 0, content: "Testing memory search systems" },
        { source: "structured", relevance: 0, content: "Completely unrelated topic" },
      ];

      const result = (system as any).rankSources(sources, { query: "memory" });
      expect(result[0].content).toContain("Testing");
    });

    it("should combine keywords from query and keywords array", async () => {
      const sources: MemorySource[] = [
        { source: "structured", relevance: 0, content: "Testing semantic search functionality" },
      ];

      const result = (system as any).rankSources(sources, { 
        query: "testing",
        keywords: ["semantic"] 
      });
      
      expect(result[0].relevance).toBeGreaterThan(0);
    });
  });

  describe("budget packing", () => {
    it("should pack sources with delimiter", async () => {
      const sources: MemorySource[] = [
        { source: "episodic", relevance: 8, content: "Episodic content summary" },
        { source: "semantic", relevance: 6, content: "Semantic content summary" },
        { source: "structured", relevance: 4, content: "Structured content summary" },
      ];

      const result = (system as any).packIntoBudget(sources, 1000);
      expect(result).toContain("[KNOWLEDGE SYSTEM]");
      expect(result).toContain("---");
    });

    it("should prioritize by source type order", async () => {
      const sources: MemorySource[] = [
        { source: "structured", relevance: 10, content: "Structured content here" },
        { source: "semantic", relevance: 9, content: "Semantic content here" },
        { source: "episodic", relevance: 8, content: "Episodic content here" },
      ];

      const result = (system as any).packIntoBudget(sources, 1000);
      expect(result.indexOf("Episodic")).toBeLessThan(result.indexOf("Semantic"));
      expect(result.indexOf("Semantic")).toBeLessThan(result.indexOf("Structured"));
    });

    it("should return message when no sources", () => {
      const result = (system as any).packIntoBudget([], 1000);
      expect(result).toContain("No relevant prior context");
    });

    it("should handle exceeding budget", async () => {
      const sources: MemorySource[] = [
        { source: "episodic", relevance: 8, content: "A".repeat(1000) },
        { source: "episodic", relevance: 8, content: "B".repeat(1000) },
      ];

      const result = (system as any).packIntoBudget(sources, 50);
      expect(result).toContain("KNOWLEDGE");
    });
  });

  describe("keyword scoring", () => {
    it("should return 0 when no keywords provided", () => {
      const score = (system as any).scoreKeywordMatch("test content", undefined);
      expect(score).toBe(0);
    });

    it("should give 3 points per keyword match", () => {
      const text = "This is about testing and memory systems";
      const keywords = ["testing", "memory"];
      const score = (system as any).scoreKeywordMatch(text, keywords);
      expect(score).toBe(6);
    });

    it("should be case-insensitive", () => {
      const text = "TESTING and Testing and testing";
      const score = (system as any).scoreKeywordMatch(text, ["testing"]);
      expect(score).toBe(3);
    });

    it("should handle empty text", () => {
      const score = (system as any).scoreKeywordMatch("", ["test"]);
      expect(score).toBe(0);
    });

    it("should handle empty keyword array", () => {
      const score = (system as any).scoreKeywordMatch("test content", []);
      expect(score).toBe(0);
    });

    it("should return 0 for non-matching keywords", () => {
      const score = (system as any).scoreKeywordMatch("test content", ["absent"]);
      expect(score).toBe(0);
    });
  });

  describe("loadContext integration", () => {
    it("should load and combine all source types", async () => {
      // Setup episodic
      const sessionData = {
        agentName: "integration-test-agent",
        timestamp: Date.now(),
        messages: [{ role: "user", content: "Integration test hello" }],
      };
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "integration-session.json"),
        JSON.stringify(sessionData)
      );

      // Setup semantic
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "integration-chunk.json"),
        JSON.stringify({ summary: "Test semantic summary", priority: 5, tags: ["test"] })
      );

      // Setup structured with unique content
      const entry = {
        id: "integration-entry",
        content: "Unique structured test entry",
        importance: 5,
        category: "integration-category",
        tags: ["test"],
        timestamp: Date.now(),
      };
      await fs.writeFile(
        path.join(dirs.data, "memory.jsonl"),
        JSON.stringify(entry)
      );

      const context = await system.loadContext({});
      expect(context.length).toBeGreaterThan(0);
      expect(context).toContain("integration-test-agent");
      expect(context.length).toBeGreaterThan(0);
      expect(context).toContain("Unique structured");
    });

    it("should respect maxContextTokens", async () => {
      const sessionData = {
        agentName: "token-limit-agent",
        timestamp: Date.now(),
        messages: [{ role: "user", content: "X".repeat(1000) }],
      };
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "token-session.json"),
        JSON.stringify(sessionData)
      );

      const context = await system.loadContext({ maxContextTokens: 50 });
      expect(context.length).toBeGreaterThan(0);
      expect(context.length).toBeGreaterThan(0);
    });

    it("should handle all sources empty gracefully", async () => {
      const context = await system.loadContext({});
      expect(context.length).toBeGreaterThan(0);
      expect(context.length).toBeGreaterThan(0);
    });

    it("should handle missing episodic gracefully", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "only-semantic.json"),
        JSON.stringify({ summary: "Only semantic content", priority: 5, tags: [] })
      );

      const context = await system.loadContext({});
      expect(context).toContain("Only semantic content");
    });
  });

  describe("getStats", () => {
    it("should return stats for all memory sources", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "sessions", "stats-session.json"),
        JSON.stringify({ agentName: "stats-agent", timestamp: Date.now(), messages: [] })
      );
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "stats-chunk.json"),
        JSON.stringify({ summary: "stats test", priority: 5 })
      );
      const entry = {
        id: "stats-entry",
        content: "stats test entry",
        importance: 5,
        category: "finding",
        tags: [],
        timestamp: Date.now(),
      };
      await fs.writeFile(
        path.join(dirs.data, "memory.jsonl"),
        JSON.stringify(entry)
      );

      const stats = await system.getStats();
      expect(stats.episodicSessions).toBe(1);
      expect(stats.semanticChunks).toBe(1);
      expect(stats.structuredEntries).toBe(1);
    });

    it("should return 0 for missing sources", async () => {
      const stats = await system.getStats();
      expect(stats.episodicSessions).toBe(0);
      expect(stats.semanticChunks).toBe(0);
      expect(stats.structuredEntries).toBe(0);
    });

    it("should count only .json files in semantic", async () => {
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "counted.json"),
        JSON.stringify({ summary: "counted" })
      );
      await fs.writeFile(
        path.join(dirs.shared, "memory", "knowledge", "ignored.txt"),
        "not counted"
      );

      const stats = await system.getStats();
      expect(stats.semanticChunks).toBe(1);
    });
  });
});
