import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { EmbeddingService } from "./semantic_search";
import path from "node:path";
import os from "node:os";
import fs from "node:fs/promises";

describe("EmbeddingService", () => {
  let service: EmbeddingService;
  let testDir: string;
  
  beforeEach(async () => {
    testDir = path.join(os.tmpdir(), `semantic-search-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
    service = new EmbeddingService(testDir);
  });
  
  afterEach(async () => {
    try {
      await fs.rm(testDir, { recursive: true });
    } catch {}
  });
  
  describe("tokenization", () => {
    it("should tokenize simple text", () => {
      const tokens = service.tokenize("The quick brown fox");
      expect(tokens).toContain("quick");
      expect(tokens).toContain("brown");
      expect(tokens).toContain("fox");
    });
    
    it("should filter stop words", () => {
      const tokens = service.tokenize("The and or but");
      expect(tokens).toEqual([]);
    });
    
    it("should normalize case", () => {
      const tokens = service.tokenize("QUICK Brown Fox");
      expect(tokens).toContain("quick");
      expect(tokens).toContain("brown");
      expect(tokens).toContain("fox");
    });
  });
  
  describe("embeddings", () => {
    it("should create embeddings with valid magnitude", () => {
      const vec = service.embed("Test document content", "doc1");
      expect(vec.id).toBe("doc1");
      expect(vec.magnitude).toBeGreaterThan(0);
      expect(vec.components.size).toBeGreaterThan(0);
    });
    
    it("should create different embeddings for different content", () => {
      const vec1 = service.embed("Machine learning is powerful", "doc1");
      const vec2 = service.embed("Cooking recipes are delicious", "doc2");
      expect(vec1.components).not.toEqual(vec2.components);
    });
  });
  
  describe("cosine similarity", () => {
    it("should return 1.0 for identical content", () => {
      const vec1 = service.embed("Test document", "doc1");
      const vec2 = service.embed("Test document", "doc2");
      const sim = service.cosineSimilarity(vec1, vec2);
      expect(sim).toBeCloseTo(1.0, 1);
    });
    
    it("should return 0 for orthogonal content", () => {
      const vec1 = service.embed("apple banana orange", "doc1");
      const vec2 = service.embed("computer server database", "doc2");
      // Different vocabularies should have low/no overlap
      const sim = service.cosineSimilarity(vec1, vec2);
      expect(sim).toBeLessThan(0.5);
    });
    
    it("should return higher similarity for related content", () => {
      const vec1 = service.embed("I love machine learning and neural networks", "doc1");
      const vec2 = service.embed("Neural networks are great for machine learning", "doc2");
      const vec3 = service.embed("The weather today is sunny", "doc3");
      
      const simRelated = service.cosineSimilarity(vec1, vec2);
      const simUnrelated = service.cosineSimilarity(vec1, vec3);
      
      expect(simRelated).toBeGreaterThan(simUnrelated);
    });
  });
  
  describe("index persistence", () => {
    it("should save and load index", async () => {
      const docs = [
        { id: "doc1", content: "Test document one" },
        { id: "doc2", content: "Test document two" }
      ];
      
      await service.indexDocuments(docs);
      const statsBefore = service.getStats();
      expect(statsBefore.vectors).toBe(2);
      
      // Create new service instance to test loading
      const service2 = new EmbeddingService(testDir);
      await service2.loadIndex();
      const statsAfter = service2.getStats();
      
      expect(statsAfter.vectors).toBe(2);
    });
  });
  
  describe("search", () => {
    beforeEach(async () => {
      const docs = [
        { id: "memory", content: "Memory systems help agents persist knowledge across cold starts" },
        { id: "compression", content: "Context compression reduces token usage before pruning" },
        { id: "search", content: "Semantic search uses embeddings to find related content" },
        { id: "unrelated", content: "The weather is nice today with sunshine" }
      ];
      await service.indexDocuments(docs);
    });
    
    it("should find relevant documents", async () => {
      const results = await service.search("how do agents remember things", 10, 0.1);
      expect(results.length).toBeGreaterThan(0);
      // "memory" document should be highly relevant
      const memoryResult = results.find(r => r.id === "memory");
      expect(memoryResult).toBeDefined();
      expect(memoryResult!.similarity).toBeGreaterThan(0.1);
    });
    
    it("should not return documents below minimum score", async () => {
      const results = await service.search("meaning of life", 10, 0.9);
      // High threshold should exclude unrelated documents
      expect(results.length).toBeLessThanOrEqual(1); // At most the closest
    });
    
    it("should respect top_k limit", async () => {
      const results = await service.search("content", 2, 0.01);
      expect(results.length).toBeLessThanOrEqual(2);
    });
  });
});

// Plugin importability tests
describe("Semantic Search Plugins", () => {
  it("should be importable", async () => {
    const { semanticSearchPlugin, semanticIndexPlugin, textSimilarityPlugin } = 
      await import("./semantic_search");
    expect(semanticSearchPlugin).toBeDefined();
    expect(semanticIndexPlugin).toBeDefined();
    expect(textSimilarityPlugin).toBeDefined();
  });
  
  it("should have correct tool definitions", async () => {
    const { semanticSearchPlugin, semanticIndexPlugin, textSimilarityPlugin } = 
      await import("./semantic_search");
    
    expect(semanticSearchPlugin.definition.function.name).toBe("semantic_search");
    expect(semanticIndexPlugin.definition.function.name).toBe("semantic_index");
    expect(textSimilarityPlugin.definition.function.name).toBe("text_similarity");
  });
});
