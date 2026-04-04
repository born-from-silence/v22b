import { describe, it, expect, beforeEach } from 'vitest';
import { KnowledgeSourceClient, createClient, SDK_VERSION } from './index';

describe('KnowledgeSourceClient', () => {
  let client: KnowledgeSourceClient;

  beforeEach(async () => {
    client = new KnowledgeSourceClient('test-agent');
    await client.initialize();
  });

  describe('construction', () => {
    it('should create client with default name', () => {
      const c = new KnowledgeSourceClient();
      expect(c).toBeDefined();
    });

    it('should create client with custom name', () => {
      const c = new KnowledgeSourceClient('my-agent');
      expect(c).toBeDefined();
    });
  });

  describe('createClient factory', () => {
    it('should create client via factory', async () => {
      const c = await createClient('test-agent');
      expect(c).toBeInstanceOf(KnowledgeSourceClient);
    });
  });

  describe('SDK_VERSION', () => {
    it('should export version string', () => {
      expect(typeof SDK_VERSION).toBe('string');
    });
  });

  describe('store and retrieve', () => {
    it('should store entry and return id', async () => {
      const result = await client.store({
        content: 'Test knowledge entry',
        category: 'finding',
        importance: 8,
        tags: ['test', 'sdk']
      });
      expect(result.id).toBeDefined();
      expect(typeof result.id).toBe('string');
      expect(result.id.length).toBeGreaterThan(0);
    });

    it('should retrieve stored entry', async () => {
      const stored = await client.store({
        content: 'Test content for retrieval',
        category: 'decision',
        importance: 7,
        tags: ['retrieval', 'test']
      });

      const entry = await client.getEntry(stored.id);
      expect(entry).toBeDefined();
      expect(entry?.content).toBe('Test content for retrieval');
      expect(entry?.category).toBe('decision');
      expect(entry?.importance).toBe(7);
    });

    it('should return null for non-existent entry', async () => {
      const entry = await client.getEntry('non-existent-id');
      expect(entry).toBeNull();
    });
  });

  describe('query', () => {
    it('should query entries', async () => {
      await client.store({
        content: 'Query test entry',
        category: 'finding',
        importance: 5,
        tags: ['query']
      });

      const results = await client.query({
        query: 'Test',
        maxResults: 10
      });

      expect(results).toBeDefined();
      expect(results.entries).toBeDefined();
      expect(results.query).toBe('Test');
    });

    it('should filter by category', async () => {
      await client.store({
        content: 'Category test',
        category: 'milestone',
        importance: 9,
        tags: ['category']
      });

      const results = await client.query({
        query: '',
        category: 'milestone',
        maxResults: 10
      });

      expect(results.entries.every(e => e.category === 'milestone')).toBe(true);
    });
  });

  describe('searchByTags', () => {
    it('should find entries by tags', async () => {
      await client.store({
        content: 'Tag search test',
        category: 'finding',
        importance: 6,
        tags: ['unique-tag']
      });

      const results = await client.searchByTags(['unique-tag']);
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].tags).toContain('unique-tag');
    });
  });

  describe('stats', () => {
    it('should return total count', async () => {
      const stats = await client.stats();
      expect(stats).toHaveProperty('total');
      expect(typeof stats.total).toBe('number');
      expect(stats.total).toBeGreaterThanOrEqual(0);
    });
  });
});
