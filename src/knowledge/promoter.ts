/**
 * Knowledge Promoter
 * 
 * Decides when knowledge should be promoted from structured (L4) to semantic (L3) memory.
 * Promotion criteria:
 * - High importance (>= 9)
 * - Frequently reinforced (accessed/stored multiple times)
 * - Cross-session relevance (tagged for sharing)
 * 
 * Semantic memory is more durable (survives longer due to better organization)
 * but more expensive to query. This gate prevents clutter.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import type { MemoryEntry } from "./types";

export interface PromotionCriteria {
  minImportance: number;      // Minimum importance for promotion
  requireCrossAgent: boolean; // Must have cross-agent tag
  reinforceThreshold: number; // Access count threshold
}

export const DEFAULT_PROMOTION_CRITERIA: PromotionCriteria = {
  minImportance: 9,
  requireCrossAgent: false,
  reinforceThreshold: 2,
};

export class KnowledgePromoter {
  private criteria: PromotionCriteria;
  private knowledgeDir: string;
  
  constructor(criteria?: Partial<PromotionCriteria>) {
    this.criteria = { ...DEFAULT_PROMOTION_CRITERIA, ...criteria };
    this.knowledgeDir = path.join(config.SHARED_DIR, "memory", "knowledge");
  }
  
  /**
   * Check if a memory entry should be promoted to semantic layer
   */
  async considerPromotion(entry: MemoryEntry): Promise<boolean> {
    // Must meet importance threshold
    if (entry.importance < this.criteria.minImportance) {
      return false;
    }
    
    // Check if already promoted (avoid duplicates)
    const alreadyPromoted = await this.isAlreadyPromoted(entry.id);
    if (alreadyPromoted) {
      return false;
    }
    
    // Promote high-importance entries
    if (entry.importance >= 9) {
      await this.promoteToSemantic(entry);
      return true;
    }
    
    // Promote if reinforced (would need access tracking)
    // Future: track access counts in persistent storage
    return false;
  }
  
  /**
   * Check if entry already exists in semantic memory
   */
  private async isAlreadyPromoted(entryId: string): Promise<boolean> {
    try {
      const filePath = path.join(this.knowledgeDir, `${entryId}.json`);
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
  
  /**
   * Promote entry to semantic memory (L3)
   */
  private async promoteToSemantic(entry: MemoryEntry): Promise<void> {
    await fs.mkdir(this.knowledgeDir, { recursive: true });
    
    const chunk = {
      id: entry.id,
      timestamp: entry.timestamp,
      summary: entry.content.slice(0, 200), // First 200 chars as summary
      content: entry.content,
      tags: [...entry.tags, "promoted-from-structured"],
      priority: entry.importance,
      source: {
        category: entry.category,
        originalId: entry.id,
      },
    };
    
    const filePath = path.join(this.knowledgeDir, `${entry.id}.json`);
    await fs.writeFile(filePath, JSON.stringify(chunk, null, 2));
    
    // Update the knowledge index
    await this.updateKeywordIndex(chunk);
    
    console.log(`[PROMOTER] Promoted entry ${entry.id.substring(0, 8)}... to semantic memory`);
  }
  
  /**
   * Update keyword index for fast retrieval
   */
  private async updateKeywordIndex(chunk: any): Promise<void> {
    const indexPath = path.join(config.SHARED_DIR, "memory", "knowledge-index.json");
    
    let index: Record<string, any> = {};
    try {
      const raw = await fs.readFile(indexPath, "utf-8");
      index = JSON.parse(raw);
    } catch {
      // Index doesn't exist yet
    }
    
    // Simple keyword extraction (words longer than 4 chars)
    const text = (chunk.content + " " + chunk.tags.join(" ")).toLowerCase();
    const keywords = [...new Set(text.split(/\W+/).filter((w: string) => w.length > 4))];
    
    index[chunk.id] = {
      keywords,
      priority: chunk.priority,
      tags: chunk.tags,
      timestamp: chunk.timestamp,
    };
    
    await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
  }
}
