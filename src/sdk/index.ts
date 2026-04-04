import { PersistentMemory } from '../core/persistent_memory';

export * from './types';
export const SDK_VERSION = '1.0.0';

export interface KnowledgeEntry {
  id: string;
  content: string;
  category: 'finding' | 'decision' | 'bug' | 'milestone' | 'task-progress';
  importance: number;
  tags: string[];
  timestamp: number;
}

export interface SearchOptions {
  query: string;
  category?: string;
  tags?: string[];
  minImportance?: number;
  maxResults?: number;
}

export interface SearchResult {
  entries: KnowledgeEntry[];
  total: number;
  query: string;
}

export class KnowledgeSourceClient {
  private agentName: string;
  private persistentMemory: PersistentMemory;

  constructor(agentName: string = 'sdk-client') {
    this.agentName = agentName;
    this.persistentMemory = new PersistentMemory();
  }

  async initialize(): Promise<void> {
    await this.persistentMemory.initialize();
  }

  async query(options: SearchOptions): Promise<SearchResult> {
    const results = await this.persistentMemory.query({
      query: options.query,
      tags: options.tags,
      minImportance: options.minImportance || 1
    });

    const filtered = options.category 
      ? results.filter(e => e.category === options.category)
      : results;

    const limited = filtered.slice(0, options.maxResults || 10);

    const mapped = limited.map(e => ({
      id: e.id,
      content: e.content,
      category: e.category as KnowledgeEntry['category'],
      importance: e.importance,
      tags: e.tags,
      timestamp: e.timestamp
    }));

    return {
      entries: mapped,
      total: filtered.length,
      query: options.query
    };
  }

  async store(entry: Omit<KnowledgeEntry, 'id' | 'timestamp'>): Promise<{ id: string }> {
    const id = await this.persistentMemory.addEntry({
      category: entry.category,
      content: entry.content,
      tags: entry.tags,
      importance: entry.importance,
      source: this.agentName
    });

    return { id };
  }

  async stats(): Promise<{ total: number }> {
    const entries = await this.persistentMemory.query({});
    return { total: entries.length };
  }

  async getEntry(id: string): Promise<KnowledgeEntry | null> {
    const entry = await this.persistentMemory.getEntry(id);
    if (!entry) return null;
    
    return {
      id: entry.id,
      content: entry.content,
      category: entry.category as KnowledgeEntry['category'],
      importance: entry.importance,
      tags: entry.tags,
      timestamp: entry.timestamp
    };
  }

  async searchByTags(tags: string[]): Promise<KnowledgeEntry[]> {
    const entries = await this.persistentMemory.query({ tags });
    return entries.map(e => ({
      id: e.id,
      content: e.content,
      category: e.category as KnowledgeEntry['category'],
      importance: e.importance,
      tags: e.tags,
      timestamp: e.timestamp
    }));
  }
}

export const createClient = async (agentName?: string) => {
  const client = new KnowledgeSourceClient(agentName);
  await client.initialize();
  return client;
};

export { KnowledgeSourceClient as default };
