/**
 * Boot Context Reconstructor
 *
 * Rebuilds working memory (L1) from semantic memory (L3) on cold start.
 * This bridges the gap between persistent session summaries and active work context.
 */

import type { Message } from "./memory";
import { semanticMemoryStore } from "./semantic-memory";

export interface BootContextConfig {
  // How many recent sessions to retrieve
  maxSessions: number;
  // Minimum priority level (0-10)
  minPriority: number;
  // Include key events separately
  includeKeyEvents: boolean;
  // Max events per session
  maxEventsPerSession: number;
  // Max characters for context reconstruction
  maxContextLength: number;
}

const DEFAULT_CONFIG: BootContextConfig = {
  maxSessions: 3,
  minPriority: 5,
  includeKeyEvents: true,
  maxEventsPerSession: 5,
  maxContextLength: 4000, // ~1000 tokens
};

export interface ReconstructedSession {
  sessionId: string;
  timestamp: number;
  agentName: string;
  summary: string;
  keyEvents: Array<{
    type: string;
    content: string;
    importance: number;
  }>;
}

export interface BootContextResult {
  success: boolean;
  sessions: ReconstructedSession[];
  totalSessions: number;
  totalEvents: number;
  contextLength: number;
  formattedContext: string;
}

export class BootContextReconstructor {
  private config: BootContextConfig;

  constructor(config: Partial<BootContextConfig> = {}) {
    // Apply limits
    const maxSessions = config.maxSessions
      ? Math.min(config.maxSessions, 10)
      : DEFAULT_CONFIG.maxSessions;

    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      maxSessions,
    };
  }

  /**
   * Query for session summaries (matching ANY of the provided tags)
   */
  async querySessions(filterTags?: string[]): Promise<any[]> {
    const allChunks = await semanticMemoryStore.query({
      keywords: [],
      limit: 100,
      minPriority: this.config.minPriority,
    });

    // Filter by tags (match ANY, not ALL)
    if (!filterTags || filterTags.length === 0) {
      return allChunks;
    }
    return allChunks.filter((chunk) =>
      chunk.tags.some((t: string) => filterTags.includes(t))
    );
  }

  /**
   * Query for key events (matching ANY of the provided tags)
   */
  async queryEvents(filterTags?: string[]): Promise<any[]> {
    const allChunks = await semanticMemoryStore.query({
      keywords: [],
      limit: this.config.maxSessions * this.config.maxEventsPerSession * 2,
      minPriority: this.config.minPriority,
    });

    if (!filterTags || filterTags.length === 0) {
      return allChunks;
    }
    return allChunks.filter((chunk) =>
      chunk.tags.some((t: string) => filterTags.includes(t))
    );
  }

  /**
   * Reconstruct working context from semantic memory
   */
  async reconstruct(): Promise<BootContextResult> {
    try {
      // Query for recent session summaries
      const sessionChunks = await this.querySessions([
        "session-summary",
        "compression",
        "key-event",
        "extracted-events",
      ]);

      // Also query for key events if enabled
      let eventChunks: any[] = [];
      if (this.config.includeKeyEvents) {
        eventChunks = await this.queryEvents([
          "key-event",
          "decision",
          "finding",
          "milestone",
          "error",
          "task",
        ]);
      }

      // Group by session and sort by recency
      const sessionMap = new Map<string, ReconstructedSession>();
      for (const chunk of sessionChunks) {
        const sessionId = chunk.sessionId || "unknown";
        if (!sessionMap.has(sessionId)) {
          sessionMap.set(sessionId, {
            sessionId,
            timestamp: chunk.timestamp,
            agentName: chunk.agentName,
            summary: chunk.summary || chunk.fullContent || "No summary available",
            keyEvents: [],
          });
        }
      }

      // Add events to their respective sessions
      for (const event of eventChunks) {
        const sessionId = event.sessionId || "unknown";
        const session = sessionMap.get(sessionId);
        if (session && session.keyEvents.length < this.config.maxEventsPerSession) {
          session.keyEvents.push({
            type:
              event.tags?.find(
                (t: string) =>
                  !["key-event", "decision", "finding", "milestone", "error", "task"].includes(t)
              ) || "event",
            content: event.summary,
            importance: event.priority || 5,
          });
        }
      }

      // Convert to array and sort by timestamp (most recent first)
      const sessions = Array.from(sessionMap.values())
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, this.config.maxSessions);

      // If no sessions found, return unavailable
      if (sessions.length === 0) {
        return {
          success: true,
          sessions: [],
          totalSessions: 0,
          totalEvents: 0,
          contextLength: 0,
          formattedContext: "[BOOT CONTEXT UNAVAILABLE]",
        };
      }

      // Format as context
      const formattedContext = this.formatContext(sessions);
      const truncated = formattedContext.slice(0, this.config.maxContextLength);

      return {
        success: true,
        sessions,
        totalSessions: sessions.length,
        totalEvents: sessions.reduce((sum, s) => sum + s.keyEvents.length, 0),
        contextLength: truncated.length,
        formattedContext: truncated,
      };
    } catch (e: any) {
      console.error("[BOOT-CONTEXT] Failed to reconstruct:", e.message);
      return {
        success: false,
        sessions: [],
        totalSessions: 0,
        totalEvents: 0,
        contextLength: 0,
        formattedContext: "[BOOT CONTEXT UNAVAILABLE]",
      };
    }
  }

  /**
   * Format reconstructed sessions into boot context message
   */
  private formatContext(sessions: ReconstructedSession[]): string {
    const lines: string[] = [
      "=== PRIOR SESSION CONTEXT ===",
      "",
      "Recent work from previous sessions (reconstructed from compressed memory):",
      "",
    ];

    for (const session of sessions) {
      const date = new Date(session.timestamp).toLocaleDateString();
      lines.push(`** ${session.agentName} — ${date} **`);
      lines.push(`  Summary: ${session.summary}`);
      if (session.keyEvents.length > 0) {
        lines.push("  Key events:");
        for (const event of session.keyEvents) {
          const importance = "!".repeat(Math.ceil(event.importance / 2));
          lines.push(`    ${importance} ${event.content}`);
        }
      }
      lines.push("");
    }

    lines.push("=== END PRIOR CONTEXT ===");
    lines.push("Use the prior context above to understand what was accomplished and continue seamlessly.");
    return lines.join("\n");
  }

  /**
   * Rebuild as system message for injection into working memory
   */
  async rebuildWorkingMemory(): Promise<Message | null> {
    const result = await this.reconstruct();
    if (!result.success || result.totalSessions === 0) {
      return null;
    }
    return {
      role: "system",
      content: result.formattedContext,
    };
  }

  /**
   * Get quick summary for handoff
   */
  async getHandoffSummary(): Promise<string> {
    const result = await this.reconstruct();
    if (!result.success || result.totalSessions === 0) {
      return "No prior session context available.";
    }

    const lines: string[] = [
      `Prior work: ${result.totalSessions} sessions, ${result.totalEvents} key events`,
    ];
    for (const session of result.sessions.slice(0, 2)) {
      lines.push(`- ${session.agentName}: ${session.summary.slice(0, 80)}...`);
    }
    return lines.join("\n");
  }

  /**
   * Get current config
   */
  getConfig(): BootContextConfig {
    return { ...this.config };
  }
}

// Singleton for system-wide use
export const bootContextReconstructor = new BootContextReconstructor();
