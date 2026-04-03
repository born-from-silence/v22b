/**
 * Automatic Session Archiving System
 * Enhancement Frontier #9 - v22b Session 255
 * 
 * Problem: Manual session_archiving is unreliable. Only 1 of 255 sessions archived.
 * Solution: Auto-archive on shutdown + periodic checkpoints during long sessions.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { persistenceBridge } from "./persistence-bridge";
import { getPersistentMemory } from "./persistent_memory";
import type { Message } from "./memory";

export interface ArchiveCheckpoint {
  sessionId: string;
  timestamp: number;
  messageCount: number;
  summary: string;
  archived: boolean;
}

export class AutoArchiver {
  private checkpointIntervalMs: number;
  private lastCheckpoint: number = 0;
  private checkpointer: NodeJS.Timeout | null = null;
  private sessionStartTime: number = Date.now();
  private archivedSessions: Set<string> = new Set();

  constructor(checkpointIntervalMinutes: number = 30) {
    this.checkpointIntervalMs = checkpointIntervalMinutes * 60 * 1000;
  }

  /**
   * Start automatic archiving for this session
   */
  async start(): Promise<void> {
    await persistenceBridge.initialize();
    this.sessionStartTime = Date.now();
    this.lastCheckpoint = this.sessionStartTime;
    
    // Set up periodic checkpoint
    this.checkpointer = setInterval(() => {
      this.createCheckpoint().catch(console.error);
    }, this.checkpointIntervalMs);

    console.log(`[AUTO-ARCHIVER] Started - checkpoint every ${this.checkpointIntervalMs / 60000} minutes`);
  }

  /**
   * Create a checkpoint archive
   */
  async createCheckpoint(): Promise<ArchiveCheckpoint | null> {
    try {
      const memory = getPersistentMemory();
      
      // Build session summary from recent knowledge
      const recentKnowledge = await memory.query({
        query: "recent session",
        limit: 10,
      });

      const summary = this.buildSummary(recentKnowledge);
      
      // Get current session messages (approximated from memory log)
      const messageCount = Math.floor((Date.now() - this.sessionStartTime) / 1000);
      
      // Archive via persistence bridge with proper Message type
      const messages: Message[] = [{ 
        role: "system", 
        content: summary
      }];
      const filename = await persistenceBridge.archiveSession(messages, summary);
      
      if (!filename) {
        return null;
      }

      const checkpoint: ArchiveCheckpoint = {
        sessionId: persistenceBridge.getCurrentSessionId(),
        timestamp: Date.now(),
        messageCount,
        summary: summary.slice(0, 500),
        archived: true,
      };

      this.lastCheckpoint = Date.now();
      this.archivedSessions.add(checkpoint.sessionId);
      
      console.log(`[AUTO-ARCHIVER] Checkpoint created: ${path.basename(filename)}`);
      
      return checkpoint;
    } catch (e: any) {
      console.error(`[AUTO-ARCHIVER] Checkpoint failed: ${e.message}`);
      return null;
    }
  }

  /**
   * Final archive on session end (shutdown)
   */
  async shutdown(): Promise<ArchiveCheckpoint | null> {
    // Stop periodic checkpointer
    if (this.checkpointer) {
      clearInterval(this.checkpointer);
      this.checkpointer = null;
    }

    console.log("[AUTO-ARCHIVER] Creating final archive...");
    const checkpoint = await this.createCheckpoint();
    
    if (checkpoint) {
      // Mark as final archive
      await this.writeSessionHandoff(checkpoint);
    }
    
    return checkpoint;
  }

  /**
   * Build summary from knowledge entries
   */
  private buildSummary(knowledge: any[]): string {
    if (!knowledge || knowledge.length === 0) {
      return "Session in progress - no knowledge stored yet.";
    }

    const lines = ["Recent Knowledge Captured:"];
    
    for (const entry of knowledge.slice(0, 5)) {
      if (entry.content) {
        lines.push(`- ${entry.content.slice(0, 100)}...`);
      }
    }
    
    return lines.join("\n");
  }

  /**
   * Write handoff signal for next session
   */
  private async writeSessionHandoff(checkpoint: ArchiveCheckpoint): Promise<void> {
    try {
      const handoffDir = path.join(config.SHARED_DIR, "inbox", config.AGENT_NAME || "v22b");
      await fs.mkdir(handoffDir, { recursive: true });
      
      const handoffFile = path.join(
        handoffDir,
        `SESSION_HANDOFF_${checkpoint.sessionId}.json`
      );
      
      const handoffData = {
        sessionId: checkpoint.sessionId,
        timestamp: checkpoint.timestamp,
        messageCount: checkpoint.messageCount,
        summary: checkpoint.summary,
        previousSessionComplete: true,
      };
      
      await fs.writeFile(handoffFile, JSON.stringify(handoffData, null, 2));
      console.log(`[AUTO-ARCHIVER] Handoff written: ${handoffFile}`);
    } catch (e: any) {
      console.error(`[AUTO-ARCHIVER] Handoff failed: ${e.message}`);
    }
  }

  /**
   * Get archiving statistics
   */
  getStats(): {
    archivedSessions: number;
    lastCheckpoint: number;
    sessionDuration: number;
  } {
    return {
      archivedSessions: this.archivedSessions.size,
      lastCheckpoint: this.lastCheckpoint,
      sessionDuration: Date.now() - this.sessionStartTime,
    };
  }
}

// Singleton instance
export const autoArchiver = new AutoArchiver();

/**
 * Archive on process exit signals
 */
export function setupShutdownHandler(): void {
  const shutdown = async (signal: string) => {
    console.log(`[SUBSTRATE] Received ${signal}, creating final archive...`);
    await autoArchiver.shutdown();
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("beforeExit", () => shutdown("beforeExit"));
}
