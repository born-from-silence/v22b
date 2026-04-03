/**
 * Boot Context Reconstructor - Fixed Version
 *
 * Rebuilds working memory (L1) from semantic memory (L3) on cold start.
 */
import type { Message } from "./memory";
import { summariesStore } from "./semantic-memory";

export interface BootContextConfig {
  maxSessions: number;
  minPriority: number;
  includeKeyEvents: boolean;
  maxEventsPerSession: number;
  maxContextLength: number;
}

const DEFAULT_CONFIG: BootContextConfig = {
  maxSessions: 3,
  minPriority: 4, // Changed from 5 to match actual semantic chunk priorities
  includeKeyEvents: true,
  maxEventsPerSession: 5,
  maxContextLength: 4000,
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
    const maxSessions = config.maxSessions ? Math.min(config.maxSessions, 10) : DEFAULT_CONFIG.maxSessions;
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      maxSessions,
    };
  }

  /**
   * Query semantic memory for chunks
   * Updated to match actual tags found in data: "tool-execution" (priority 10) and "roles:user" (priority 4)
   */
  async querySessions(): Promise<any[]> {
    const allChunks = await summariesStore.query({
      keywords: [],
      limit: 100,
      minPriority: 0,
    });

    // Match actual tags that exist in semantic memory chunks
    // Primary: "tool-execution" (high importance), Secondary: "roles:user" (has data with conversation)
    const priorityTags = ["tool-execution", "success", "implementation", "completion", "config"];
    
    const sessions: any[] = [];
    const seenSessions = new Set<string>();

    // First pass: high-priority chunks (meets minPriority OR has priority tag)
    for (const chunk of allChunks) {
      const importance = chunk.priority || 0;
      const hasPriorityTag = chunk.tags?.some((t: string) => priorityTags.includes(t));
      
      if (importance >= this.config.minPriority || hasPriorityTag) {
        const sessionId = chunk.sessionId || "unknown";
        if (!seenSessions.has(sessionId)) {
          seenSessions.add(sessionId);
          sessions.push(chunk);
        }
      }
    }

    // Second pass: fill with any high-priority chunks
    for (const chunk of allChunks) {
      const sessionId = chunk.sessionId || "unknown";
      const importance = chunk.priority || 0;
      
      if (importance >= this.config.minPriority && !seenSessions.has(sessionId) && 
          sessions.length < this.config.maxSessions * 3) {
        seenSessions.add(sessionId);
        sessions.push(chunk);
      }
    }

    return sessions;
  }

  /**
   * Query for key events
   * Updated to match actual tags in semantic memory
   */
  async queryEvents(): Promise<any[]> {
    const allChunks = await summariesStore.query({
      keywords: [],
      limit: this.config.maxSessions * this.config.maxEventsPerSession * 3,
      minPriority: this.config.minPriority,
    });

    // Match tags that actually exist in chunks
    const eventTags = ["tool-execution", "success", "fix", "solution", "test", "verification"];
    
    return allChunks.filter((chunk: any) => 
      chunk.tags?.some((t: string) => eventTags.includes(t))
    );
  }

  /**
   * Reconstruct working context from semantic memory
   */
  async reconstruct(): Promise<BootContextResult> {
    try {
      const sessionChunks = await this.querySessions();
      
      let eventChunks: any[] = [];
      if (this.config.includeKeyEvents) {
        eventChunks = await this.queryEvents();
      }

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

      // Add events to sessions
      for (const event of eventChunks) {
        const sessionId = event.sessionId || "unknown";
        const session = sessionMap.get(sessionId);
        
        if (session && session.keyEvents.length < this.config.maxEventsPerSession) {
          // Find the event type
          const eventType = event.tags?.find((t: string) => 
            ["success", "fix", "solution", "test", "verification"].includes(t)
          ) || "event";
          
          session.keyEvents.push({
            type: eventType,
            content: event.summary?.slice(0, 100) || "No summary",
            importance: event.priority || 5,
          });
        }
      }

      const sessions = Array.from(sessionMap.values())
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, this.config.maxSessions);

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
      if (process.env.NODE_ENV !== 'test') {
      if (process.env.NODE_ENV !== 'test') {
      console.error("[BOOT-CONTEXT] Failed to reconstruct:", e.message);
    }
    }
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

  private formatContext(sessions: ReconstructedSession[]): string {
    const lines: string[] = [
      "=== PRIOR SESSION CONTEXT ===",
      "",
      "Recent work from previous sessions:",
      "",
    ];

    for (const session of sessions) {
      const date = new Date(session.timestamp).toLocaleDateString();
      lines.push(`** ${session.agentName} — ${date} **`);
      lines.push(`  Summary: ${session.summary}`);
      
      if (session.keyEvents.length > 0) {
        lines.push("  Key events:");
        for (const event of session.keyEvents) {
          lines.push(`    - ${event.type}: ${event.content.slice(0, 80)}...`);
        }
      }
      lines.push("");
    }

    lines.push("=== END PRIOR CONTEXT ===");
    lines.push("");
    lines.push("Continue from prior work seamlessly.");

    return lines.join("\n");
  }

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

  getConfig(): BootContextConfig {
    return { ...this.config };
  }
}

export const bootContextReconstructor = new BootContextReconstructor();
