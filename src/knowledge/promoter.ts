import path from "node:path";
import fs from "node:fs/promises";
import { config } from "../utils/config";
import type { MemoryEntry } from "../core/persistent_memory";

/**
 * KnowledgePromoter
 * 
 * Automatically promotes high-importance memory entries to the
 * semantic knowledge graph for better retrieval.
 */
export class KnowledgePromoter {
  private knowledgeDir: string;
  private indexFile: string;

  constructor() {
    this.knowledgeDir = path.join(config.SHARED_DIR, "memory", "knowledge");
    this.indexFile = path.join(this.knowledgeDir, "index.json");
  }

  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.knowledgeDir, { recursive: true });
      
      // Ensure index exists
      try {
        await fs.access(this.indexFile);
      } catch {
        await fs.writeFile(this.indexFile, JSON.stringify({ entries: [] }));
      }
    } catch (err) {
      console.error("[KNOWLEDGE_PROMOTER] Failed to initialize:", err);
    }
  }

  /**
   * Check if a memory entry should be promoted and promote if criteria met
   * Returns true if was promoted, false otherwise
   */
  async considerPromotion(entry: MemoryEntry | null): Promise<boolean> {
    if (!entry) return false;
    if (entry.importance < 8) return false;
    
    const promotedId = await this.promoteEntry(entry);
    return promotedId !== null;
  }

  /**
   * Promote a memory entry to knowledge graph if it meets criteria
   * Returns the knowledge ID if promoted, null otherwise
   */
  async promoteEntry(entry: Omit<MemoryEntry, "id" | "timestamp">): Promise<string | null> {
    await this.initialize();

    // Only promote important findings
    if (entry.importance < 7) {
      return null;
    }

    const knowledgeId = `kg-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const timestamp = Date.now();

    const knowledgeChunk = {
      id: knowledgeId,
      timestamp,
      type: entry.category,
      content: entry.content,
      importance: entry.importance,
      tags: entry.tags,
      source: entry.source || "memory-method",
    };

    const filePath = path.join(this.knowledgeDir, `${knowledgeId}.json`);
    
    await fs.writeFile(filePath, JSON.stringify(knowledgeChunk, null, 2));

    // Update index
    await this.updateIndex(knowledgeChunk);

    return knowledgeId;
  }

  private async updateIndex(chunk: any): Promise<void> {
    try {
      const data = await fs.readFile(this.indexFile, "utf-8");
      const index = JSON.parse(data);
      index.entries.push({
        id: chunk.id,
        timestamp: chunk.timestamp,
        type: chunk.type,
        importance: chunk.importance,
        tags: chunk.tags,
        preview: chunk.content.slice(0, 100),
      });
      await fs.writeFile(this.indexFile, JSON.stringify(index, null, 2));
    } catch (err) {
      console.error("[KNOWLEDGE_PROMOTER] Failed to update index:", err);
    }
  }
}

export const knowledgePromoter = new KnowledgePromoter();
