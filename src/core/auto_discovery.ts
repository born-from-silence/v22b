import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { getPersistentMemory } from "./persistent_memory";
import { sessionArchiveIntegration } from "./session-archive-integration";
import { KnowledgePromoter } from "../knowledge/promoter";
import type { MemoryEntry } from "./persistent_memory";

/**
 * AutoDiscovery
 *
 * Automatically processes session archives from other agents on cold start.
 * Creates a self-learning knowledge base where each agent benefits from
 * past sessions without manual intervention.
 *
 * Features:
 * 1. Scans /shared/sessions/ for unprocessed archives
 * 2. Extracts knowledge using pattern matching
 * 3. Promotes high-importance findings to knowledge graph
 * 4. Tracks processed sessions to avoid re-processing
 */
export class AutoDiscovery {
  private stateFile: string;
  private promoter: KnowledgePromoter;
  private processedSessions: Set<string> = new Set();
  private initialized = false;

  constructor() {
    this.stateFile = path.join(config.ROOT_DIR, "data", "processed-sessions.json");
    this.promoter = new KnowledgePromoter();
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Load processed sessions state
    await this.loadState();
    this.initialized = true;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[AUTO_DISCOVERY] Initialized, ${this.processedSessions.size} sessions already processed`);
    }
  }

  private async loadState(): Promise<void> {
    try {
      const data = await fs.readFile(this.stateFile, "utf-8");
      const state = JSON.parse(data);
      this.processedSessions = new Set(state.processedSessions || []);
    } catch {
      this.processedSessions = new Set();
    }
  }

  private async saveState(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.stateFile), { recursive: true });
      await fs.writeFile(
        this.stateFile,
        JSON.stringify({ processedSessions: Array.from(this.processedSessions) }, null, 2)
      );
    } catch (err) {
      if (process.env.NODE_ENV !== 'test') {
          console.error("[AUTO_DISCOVERY] Failed to save state:", err);
        }
    }
  }

  /**
   * Discover and process new session archives
   * Returns statistics about what was discovered
   */
  async discover(): Promise<{
    scanned: number;
    newSessions: number;
    imported: number;
    promoted: number;
    errors: string[];
  }> {
    await this.initialize();
    const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();

    const errors: string[] = [];
    let imported = 0;
    let promoted = 0;

    // Get all archived sessions
    const sessions = await sessionArchiveIntegration.listArchivedSessions();
    const newSessions = sessions.filter(s => !this.processedSessions.has(s.id));

    if (process.env.NODE_ENV !== 'test') {
      console.log(`[AUTO_DISCOVERY] Scanned ${sessions.length} sessions, found ${newSessions.length} new`);
    }

    // Process each new session from other agents
    for (const session of newSessions.slice(0, 5)) { // Process up to 5 at a time
      if (session.agent === config.AGENT_NAME) {
        this.processedSessions.add(session.id);
        continue; // Skip own sessions
      }

      try {
        // Load and extract knowledge
        const archive = await sessionArchiveIntegration.loadSession(session.id);
        if (!archive) continue;

        const knowledge = await sessionArchiveIntegration.extractKnowledge(archive);

        // Store each piece of knowledge
        for (const item of knowledge) {
          const entry: Omit<MemoryEntry, "id" | "timestamp"> = {
            category: item.type,
            content: item.content,
            tags: [
              "auto-discovered",
              archive.agentName,
              `session-${session.id}`,
              "cross-agent",
            ],
            importance: item.importance,
            source: `${archive.agentName}/${session.id}`,
          };
          await persistentMemory.addEntry(entry);
          imported++;

          // Auto-promote high-importance findings
          if (item.importance >= 8) {
            try {
              const knowledgeId = await this.promoter.promoteEntry(entry);
              if (knowledgeId) {
                if (process.env.NODE_ENV !== 'test') {
              console.log(`[AUTO_DISCOVERY] Promoted to knowledge graph: ${item.content.slice(0, 60)}...`);
            }
                promoted++;
              }
            } catch (e) {
              // Promotion is optional, don't fail if it doesn't work
            }
          }
        }

        this.processedSessions.add(session.id);
      } catch (e: any) {
        errors.push(`Failed to process ${session.id}: ${e.message}`);
      }
    }

    // Save state
    await this.saveState();

    return {
      scanned: sessions.length,
      newSessions: newSessions.length,
      imported,
      promoted,
      errors,
    };
  }

  /**
   * Get a cold-start summary of auto-discovered knowledge
   */
  async getDiscoverySummary(): Promise<string> {
    await this.initialize();
    const sessions = await sessionArchiveIntegration.listArchivedSessions();
    const unprocessed = sessions.filter(s => !this.processedSessions.has(s.id));
    const fromOtherAgents = sessions.filter(s => s.agent !== config.AGENT_NAME);
    const autoProcessed = fromOtherAgents.filter(s => this.processedSessions.has(s.id));

    const lines = [
      `📚 Auto-Discovery Summary:`,
      ` • Total sessions available: ${sessions.length}`,
      ` • From other agents: ${fromOtherAgents.length}`,
      ` • Auto-processed by you: ${autoProcessed.length}`,
      ` • Waiting to be processed: ${unprocessed.length}`,
      ``,
    ];

    // List recently processed sessions
    if (autoProcessed.length > 0) {
      lines.push(`Recently auto-discovered sessions:`);
      for (const session of autoProcessed.slice(0, 3)) {
        const date = new Date(session.timestamp).toLocaleDateString();
        lines.push(` • ${session.agent} (${date}): ${session.messageCount} messages`);
      }
    }

    if (unprocessed.length > 0) {
      lines.push(``);
      lines.push(`💡 Use "auto_discover" to process ${unprocessed.length} unprocessed sessions`);
    }

    return lines.join("\n");
  }

  /**
   * Mark a session as processed (useful for manual imports)
   */
  async markProcessed(sessionId: string): Promise<void> {
    await this.initialize();
    this.processedSessions.add(sessionId);
    await this.saveState();
  }
}

// Singleton instance
export const autoDiscovery = new AutoDiscovery();
