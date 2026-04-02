import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";

export interface MemoryEntry {
  id: string;
  timestamp: number;
  category: string;
  content: string;
  tags: string[];
  importance: number; // 1-10, higher = more important
  source?: string; // e.g., session file, web search, etc.
}

export interface MemoryQuery {
  category?: string;
  tags?: string[];
  since?: number;
  until?: number;
  minImportance?: number;
  limit?: number;
  query?: string; // simple text matching
}

/**
 * PersistentMemory provides cross-session knowledge storage.
 * Stores entries in a JSONL file for append-only durability.
 * Uses a simple in-memory index for retrieval.
 * 
 * NOTE: The singleton instance is now LAZILY initialized to avoid
 * capturing paths at import time (Bug B fix for test isolation).
 */
export class PersistentMemory {
  private dataDir: string;
  private memoryFile: string;
  private entries: Map<string, MemoryEntry> = new Map();
  private indexByCategory: Map<string, Set<string>> = new Map();
  private indexByTag: Map<string, Set<string>> = new Map();
  private initialized: boolean = false;

  constructor(dataDirOverride?: string) {
    // Bug B fix: Use override for tests, or compute at construction
    // Caller can provide override for test isolation
    if (dataDirOverride) {
      this.dataDir = dataDirOverride;
    } else {
      // Allow test environment detection for isolation
      const rootDir = process.env.NODE_ENV === 'test' 
        ? (process.env.SUBSTRATE_ROOT || process.cwd())
        : config.ROOT_DIR;
      this.dataDir = path.join(rootDir, "data");
    }
    this.memoryFile = path.join(this.dataDir, "memory.jsonl");
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Ensure data directory exists
    await fs.mkdir(this.dataDir, { recursive: true });

    // Load existing entries
    await this.loadFromDisk();
    this.initialized = true;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[PERSISTENT_MEMORY] Loaded ${this.entries.size} entries from ${this.memoryFile}`);
    }
  }

  private async loadFromDisk(): Promise<void> {
    try {
      const data = await fs.readFile(this.memoryFile, "utf-8");
      const lines = data.split("\n").filter(line => line.trim());
      for (const line of lines) {
        try {
          const entry: MemoryEntry = JSON.parse(line);
          this.addToIndex(entry);
        } catch (e) {
          if (process.env.NODE_ENV !== 'test') {
            console.error("[PERSISTENT_MEMORY] Failed to parse entry:", line);
          }
        }
      }
    } catch (e: any) {
      if (e.code !== "ENOENT") {
        if (process.env.NODE_ENV !== 'test') {
          console.error("[PERSISTENT_MEMORY] Error loading memory file:", e);
        }
      }
      // File doesn't exist yet - that's fine
    }
  }

  private addToIndex(entry: MemoryEntry): void {
    this.entries.set(entry.id, entry);

    // Index by category
    if (!this.indexByCategory.has(entry.category)) {
      this.indexByCategory.set(entry.category, new Set());
    }
    this.indexByCategory.get(entry.category)!.add(entry.id);

    // Index by tags
    for (const tag of entry.tags) {
      if (!this.indexByTag.has(tag)) {
        this.indexByTag.set(tag, new Set());
      }
      this.indexByTag.get(tag)!.add(entry.id);
    }
  }

  private removeFromIndex(entry: MemoryEntry): void {
    this.entries.delete(entry.id);

    // Remove from category index
    this.indexByCategory.get(entry.category)?.delete(entry.id);

    // Remove from tag index
    for (const tag of entry.tags) {
      this.indexByTag.get(tag)?.delete(entry.id);
    }
  }

  async addEntry(entry: Omit<MemoryEntry, "id" | "timestamp">): Promise<string> {
    await this.initialize(); // Ensure initialized
    
    const fullEntry: MemoryEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
    };

    this.addToIndex(fullEntry);

    // Append to file (append-only for durability)
    await fs.appendFile(this.memoryFile, JSON.stringify(fullEntry) + "\n");
    return fullEntry.id;
  }

  async getEntry(id: string): Promise<MemoryEntry | undefined> {
    await this.initialize();
    return this.entries.get(id);
  }

  async updateEntry(id: string, updates: Partial<Omit<MemoryEntry, "id" | "timestamp">>): Promise<boolean> {
    await this.initialize();
    const entry = this.entries.get(id);
    if (!entry) return false;

    // Remove old index
    this.removeFromIndex(entry);

    // Apply updates
    const updatedEntry = { ...entry, ...updates };

    // Add back to index
    this.addToIndex(updatedEntry);

    // Rewrite entire file (inefficient but simple)
    await this.persistAll();
    return true;
  }

  async deleteEntry(id: string): Promise<boolean> {
    await this.initialize();
    const entry = this.entries.get(id);
    if (!entry) return false;

    this.removeFromIndex(entry);
    await this.persistAll();
    return true;
  }

  async query(q: MemoryQuery): Promise<MemoryEntry[]> {
    await this.initialize();
    let candidateIds: Set<string> | null = null;

    // Filter by category
    if (q.category) {
      const categorySet = this.indexByCategory.get(q.category) || new Set();
      candidateIds = candidateIds ? new Set([...candidateIds].filter(id => categorySet.has(id))) : new Set(categorySet);
    }

    // Filter by tags (intersection)
    if (q.tags && q.tags.length > 0) {
      const tagIntersection = new Set<string>();
      let first = true;
      for (const tag of q.tags) {
        const tagSet = this.indexByTag.get(tag) || new Set();
        if (first) {
          for (const id of tagSet) tagIntersection.add(id);
          first = false;
        } else {
          for (const id of tagIntersection) {
            if (!tagSet.has(id)) tagIntersection.delete(id);
          }
        }
      }
      candidateIds = candidateIds ? new Set([...candidateIds].filter(id => tagIntersection.has(id))) : tagIntersection;
    }

    // If no category/tag filters, start with all entries
    if (!candidateIds) {
      candidateIds = new Set(this.entries.keys());
    }

    // Convert to array and apply remaining filters
    let results = [...candidateIds].map(id => this.entries.get(id)!);

    if (q.since) {
      results = results.filter(e => e.timestamp >= q.since!);
    }

    if (q.until) {
      results = results.filter(e => e.timestamp <= q.until!);
    }

    if (q.minImportance) {
      results = results.filter(e => e.importance >= q.minImportance!);
    }

    if (q.query) {
      const queryLower = q.query.toLowerCase();
      results = results.filter(e => 
        e.content.toLowerCase().includes(queryLower) ||
        e.tags.some(t => t.toLowerCase().includes(queryLower))
      );
    }

    // Sort by importance desc, then timestamp desc
    results.sort((a, b) => {
      if (b.importance !== a.importance) return b.importance - a.importance;
      return b.timestamp - b.timestamp;
    });

    // Apply limit
    if (q.limit && q.limit > 0) {
      results = results.slice(0, q.limit);
    }

    return results;
  }

  async getCategories(): Promise<string[]> {
    await this.initialize();
    return [...this.indexByCategory.keys()].sort();
  }

  async getTags(): Promise<string[]> {
    await this.initialize();
    return [...this.indexByTag.keys()].sort();
  }

  private async persistAll(): Promise<void> {
    const lines = [...this.entries.values()]
      .sort((a, b) => a.timestamp - b.timestamp)
      .map(e => JSON.stringify(e))
      .join("\n");
    await fs.writeFile(this.memoryFile, lines + "\n");
  }

  getStats(): { totalEntries: number; categories: number; tags: number } {
    return {
      totalEntries: this.entries.size,
      categories: this.indexByCategory.size,
      tags: this.indexByTag.size,
    };
  }
}

// LAZY singleton instance - not created until first access
// This fixes Bug B where path was captured at import time
let _persistentMemoryInstance: PersistentMemory | null = null;

/**
 * Get the singleton PersistentMemory instance.
 * Lazily initialized on first call to avoid test contamination.
 */
export function getPersistentMemory(): PersistentMemory {
  if (!_persistentMemoryInstance) {
    _persistentMemoryInstance = new PersistentMemory();
  }
  return _persistentMemoryInstance;
}

/**
 * Create a test-isolated PersistentMemory instance.
 * For use in tests only - creates a fresh instance with custom path.
 */
export function createTestPersistentMemory(testDataDir: string): PersistentMemory {
  return new PersistentMemory(testDataDir);
}

// Deprecated: Use getPersistentMemory() instead
// Kept for backward compatibility but will be removed
export const persistentMemory = new PersistentMemory();

/**
 * Clear the singleton instance. For testing only.
 */
export function clearPersistentMemoryInstance(): void {
  _persistentMemoryInstance = null;
}
