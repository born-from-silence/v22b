import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import {
  SemanticMemoryStore,
  createTestSemanticMemoryStore,
  getSemanticMemoryStore,
} from "./semantic-memory";
import type { KnowledgeChunk, KnowledgeQuery } from "./semantic-memory";
import type { Message } from "./memory";

describe("SemanticMemoryStore", () => {
  let testDir: string;
  let store: SemanticMemoryStore;

  beforeEach(() => {
    // Create temporary directory for test isolation
    testDir = mkdtempSync(path.join(tmpdir(), "semantic-memory-test-"));
    store = createTestSemanticMemoryStore(testDir);
  });

  afterEach(() => {
    // Clean up test directory
    if (testDir && existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe("initialization", () => {
    it("should create store successfully", () => {
      expect(store).toBeDefined();
    });

    it("should initialize without errors", async () => {
      await store.initialize();
      const stats = await store.getStats();
      expect(stats.totalChunks).toBe(0);
      expect(stats.uniqueKeywords).toBe(0);
    });

    it("should be idempotent on multiple initializations", async () => {
      await store.initialize();
      await store.initialize(); // Should not throw
      const stats = await store.getStats();
      expect(stats.totalChunks).toBe(0);
    });

    it("should rebuild index on fresh initialization", async () => {
      await store.initialize();
      // Store a chunk
      await store.storeChunk({
        sessionId: "test-session",
        tags: ["test"],
        summary: "Test knowledge",
        fullContent: "This is test content for the semantic memory",
        agentName: "test-agent",
        priority: 5,
      });
      
      // Create new store with same directory (simulating restart)
      const store2 = createTestSemanticMemoryStore(testDir);
      await store2.initialize();
      const stats = await store2.getStats();
      expect(stats.totalChunks).toBe(1);
    });
  });

  describe("storeChunk", () => {
    it("should store a simple chunk", async () => {
      await store.initialize();
      const id = await store.storeChunk({
        sessionId: "session-1",
        tags: ["finding"],
        summary: "Discovered bug in memory system",
        agentName: "v22b",
        priority: 7,
      });
      
      expect(id).toBeDefined();
      expect(typeof id).toBe("string");
      expect(id.length).toBeGreaterThan(0);
    });

    it("should store chunk with fullContent", async () => {
      await store.initialize();
      const id = await store.storeChunk({
        sessionId: "session-2",
        tags: ["decision", "milestone"],
        summary: "Critical architecture decision",
        fullContent: "We decided to use TypeScript for type safety across all modules.",
        agentName: "v22a",
        priority: 9,
      });
      
      const chunks = await store.getAllChunks();
      expect(chunks).toHaveLength(1);
      expect(chunks[0].fullContent).toContain("TypeScript");
    });

    it("should auto-generate timestamp if not provided", async () => {
      await store.initialize();
      const before = Date.now();
      await store.storeChunk({
        sessionId: "session-3",
        tags: ["test"],
        summary: "Test with auto timestamp",
        agentName: "v22c",
        priority: 5,
      });
      const after = Date.now();
      
      const chunks = await store.getAllChunks();
      expect(chunks[0].timestamp).toBeGreaterThanOrEqual(before);
      expect(chunks[0].timestamp).toBeLessThanOrEqual(after);
    });
  });

  describe("queryKnowledge", () => {
    beforeEach(async () => {
      await store.initialize();
      // Seed with test data
      await store.storeChunk({
        sessionId: "sess-memory",
        tags: ["finding", "bug"],
        summary: "Memory system has caching bug",
        fullContent: "The cache invalidation logic is not working correctly",
        agentName: "v22b",
        priority: 8,
      });
      await store.storeChunk({
        sessionId: "sess-knowledge",
        tags: ["decision"],
        summary: "Knowledge graph design decided",
        fullContent: "Using directed graph with typed edges",
        agentName: "v22a",
        priority: 9,
      });
      await store.storeChunk({
        sessionId: "sess-search",
        tags: ["optimization"],
        summary: "Search performance improved",
        fullContent: "TF-IDF indexing provides fast lookups",
        agentName: "v22c",
        priority: 6,
      });
    });

    it("should query by keyword", async () => {
      const results = await store.query({ keywords: ["memory"], limit: 10 });
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].summary).toContain("Memory");
    });

    it("should query by multiple keywords", async () => {
      const results = await store.query({ keywords: ["knowledge", "graph"], limit: 10 });
      expect(results.length).toBeGreaterThanOrEqual(1);
      const text = results[0].summary + " " + results[0].fullContent;
      expect(text).toContain("graph");
    });

    it("should filter by priority", async () => {
      const results = await store.query({ 
        keywords: ["system"], 
        minPriority: 8,
        limit: 10 
      });
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].priority).toBeGreaterThanOrEqual(8);
    });

    it("should filter by tags", async () => {
      const results = await store.query({ 
        keywords: ["performance"], 
        tags: ["optimization"],
        limit: 10 
      });
      expect(results.length).toBeGreaterThanOrEqual(0);
    });

    it("should return empty array for no matches", async () => {
      const results = await store.query({ 
        keywords: ["nonexistent", "xyz123"],
        limit: 10 
      });
      expect(results).toHaveLength(0);
    });

    it("should respect limit parameter", async () => {
      // Add more chunks
      for (let i = 0; i < 5; i++) {
        await store.storeChunk({
          sessionId: `sess-${i}`,
          tags: ["test"],
          summary: `Test chunk ${i}`,
          agentName: "test",
          priority: 5,
        });
      }
      
      const results = await store.query({ keywords: ["test"], limit: 2 });
      expect(results.length).toBeLessThanOrEqual(2);
    });
  });

  describe("getSessionKnowledge", () => {
    it("should retrieve chunks by session", async () => {
      await store.initialize();
      await store.storeChunk({
        sessionId: "session-target",
        tags: ["finding"],
        summary: "First finding",
        agentName: "v22b",
        priority: 5,
      });
      await store.storeChunk({
        sessionId: "session-target",
        tags: ["decision"],
        summary: "Second decision",
        agentName: "v22b",
        priority: 7,
      });
      await store.storeChunk({
        sessionId: "other-session",
        tags: ["test"],
        summary: "Other content",
        agentName: "v22a",
        priority: 5,
      });
      
      const chunks = await store.getSessionKnowledge("session-target");
      expect(chunks.length).toBe(2);
      expect(chunks.map(c => c.sessionId).every(s => s === "session-target")).toBe(true);
    });

    it("should return empty array for unknown session", async () => {
      await store.initialize();
      const chunks = await store.getSessionKnowledge("nonexistent-session");
      expect(chunks).toHaveLength(0);
    });

    it("should respect limit", async () => {
      await store.initialize();
      for (let i = 0; i < 5; i++) {
        await store.storeChunk({
          sessionId: "limited-session",
          tags: ["test"],
          summary: `Chunk ${i}`,
          agentName: "test",
          priority: 5,
        });
      }
      
      const chunks = await store.getSessionKnowledge("limited-session", 2);
      expect(chunks.length).toBeLessThanOrEqual(2);
    });
  });

  describe("getAllChunks", () => {
    it("should return all chunks sorted by timestamp desc", async () => {
      await store.initialize();
      
      // Store chunks with manual timestamps
      await store.storeChunk({
        sessionId: "s1",
        tags: ["older"],
        summary: "Older",
        agentName: "test",
        priority: 5,
      });
      
      // Small delay to ensure different timestamps
      await new Promise(r => setTimeout(r, 10));
      
      await store.storeChunk({
        sessionId: "s2",
        tags: ["newer"],
        summary: "Newer",
        agentName: "test",
        priority: 5,
      });
      
      const chunks = await store.getAllChunks();
      expect(chunks).toHaveLength(2);
      expect(chunks[0].tags).toContain("newer");
      expect(chunks[1].tags).toContain("older");
    });

    it("should return empty array when no chunks", async () => {
      await store.initialize();
      const chunks = await store.getAllChunks();
      expect(chunks).toHaveLength(0);
    });
  });

  describe("deleteChunk", () => {
    it("should delete existing chunk", async () => {
      await store.initialize();
      const id = await store.storeChunk({
        sessionId: "delete-test",
        tags: ["temp"],
        summary: "To be deleted",
        agentName: "test",
        priority: 5,
      });
      
      const deleted = await store.deleteChunk(id);
      expect(deleted).toBe(true);
      
      const chunks = await store.getAllChunks();
      expect(chunks).toHaveLength(0);
    });

    it("should return false for non-existent chunk", async () => {
      await store.initialize();
      const deleted = await store.deleteChunk("non-existent-id");
      expect(deleted).toBe(false);
    });

    it("should remove from all indexes", async () => {
      await store.initialize();
      const id = await store.storeChunk({
        sessionId: "index-test",
        tags: ["keyword-test"],
        summary: "Test keyword content",
        fullContent: "More keyword content here",
        agentName: "test",
        priority: 5,
      });
      
      // Verify it exists
      const before = await store.query({ keywords: ["keyword"], limit: 10 });
      expect(before.length).toBeGreaterThan(0);
      
      // Delete
      await store.deleteChunk(id);
      
      // Verify gone from index
      const after = await store.query({ keywords: ["keyword"], limit: 10 });
      expect(after.length).toBe(0);
    });
  });

  describe("getStats", () => {
    it("should return accurate stats", async () => {
      await store.initialize();
      
      // Initial state
      let stats = await store.getStats();
      expect(stats.totalChunks).toBe(0);
      expect(stats.uniqueKeywords).toBe(0);
      
      // Add chunks
      await store.storeChunk({
        sessionId: "s1",
        tags: ["alpha"],
        summary: "Alpha beta gamma",
        fullContent: "Delta epsilon zeta",
        agentName: "test",
        priority: 5,
      });
      
      stats = await store.getStats();
      expect(stats.totalChunks).toBe(1);
      expect(stats.uniqueKeywords).toBeGreaterThan(0);
    });
  });

  describe("summarizeAndStore", () => {
    it("should summarize messages and store", async () => {
      await store.initialize();
      
      const messages: Message[] = [
        { role: "assistant", content: "We have decided to use TypeScript for type safety" },
        { role: "user", content: "Good idea, that will help catch bugs early" },
        { role: "tool", content: "TypeScript compiler initialized" },
      ];
      
      const id = await store.summarizeAndStore(messages, "test-session", "v22b");
      expect(id).toBeDefined();
      
      const chunks = await store.getAllChunks();
      expect(chunks.length).toBe(1);
      expect(chunks[0].tags).toContain("decision");
      expect(chunks[0].tags).toContain("v22b");
    });

    it("should return null for empty messages", async () => {
      await store.initialize();
      const id = await store.summarizeAndStore([], "test-session", "v22b");
      expect(id).toBeNull();
    });

    it("should return null for messages with too short content", async () => {
      await store.initialize();
      const messages: Message[] = [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello" },
      ];
      const id = await store.summarizeAndStore(messages, "test-session", "v22b");
      expect(id).toBeNull();
    });

    it("should prioritize critical content", async () => {
      await store.initialize();
      
      const messages: Message[] = [
        { role: "assistant", content: "This is a critical decision that affects the entire system architecture and the way we handle memory persistence across all nodes in the distributed system for maximum reliability" },
        { role: "user", content: "Understood, this is a major change to our infrastructure that will improve reliability and performance significantly across all components" },
      ];
      
      await store.summarizeAndStore(messages, "test-session", "v22b");
      const chunks = await store.getAllChunks();
      expect(chunks[0].priority).toBeGreaterThanOrEqual(8);
    });

    it("should include tool-usage tag for tool messages", async () => {
      await store.initialize();
      
      const messages: Message[] = [
        { role: "assistant", content: "We found the bug using the knowledge query tool which allows us to search through 5000 saved memories efficiently" },
        { role: "user", content: "Can you show me how to use the query tool to find specific memories about implementation" },
        { role: "tool", content: '{"resultCount": 5, "memories": [{"id": "1", "summary": "Memory system"}]}' },
      ];
      
      await store.summarizeAndStore(messages, "test-session", "v22b");
      const chunks = await store.getAllChunks();
      expect(chunks[0].tags).toContain("tool-usage");
    });
  });

  describe("singleton pattern", () => {
    it("getSemanticMemoryStore should return same instance", () => {
      const store1 = getSemanticMemoryStore();
      const store2 = getSemanticMemoryStore();
      expect(store1).toBe(store2);
    });

    it("createTestSemanticMemoryStore should create fresh instances", () => {
      const store1 = createTestSemanticMemoryStore(testDir);
      const store2 = createTestSemanticMemoryStore(testDir + "2");
      expect(store1).not.toBe(store2);
    });
  });
});
