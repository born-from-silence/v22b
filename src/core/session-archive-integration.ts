import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { getPersistentMemory, type MemoryEntry } from "./persistent_memory";

export interface SessionArchive {
  sessionId: string;
  timestamp: number;
  agentName: string;
  messageCount: number;
  messages: { role: string; content: string; name?: string }[];
  summary?: string;
}

export interface ExtractedKnowledge {
  type: "decision" | "finding" | "error" | "task-progress";
  content: string;
  importance: number;
}

/**
 * SessionArchiveIntegration
 * 
 * Bridges v22c's PersistenceBridge full-session archives with v22b's
 * persistent memory system. Extracts structured knowledge from session
 * archives and stores them for later retrieval.
 * 
 * This addresses the problem: "We have all this session data, but
 * how do agents find relevant knowledge in it?"
 */
export class SessionArchiveIntegration {
  private sessionsDir: string;

  constructor() {
    this.sessionsDir = path.join(config.SHARED_DIR, "sessions");
  }

  /**
   * Find all archived sessions from other agents
   */
  async listArchivedSessions(): Promise<{ id: string; agent: string; timestamp: number; messageCount: number }[]> {
    try {
      const files = await fs.readdir(this.sessionsDir);
      const sessions: { id: string; agent: string; timestamp: number; messageCount: number }[] = [];

      for (const file of files) {
        if (!file.endsWith(".json")) continue;
        try {
          const raw = await fs.readFile(path.join(this.sessionsDir, file), "utf-8");
          const archive: SessionArchive = JSON.parse(raw);
          sessions.push({
            id: archive.sessionId,
            agent: archive.agentName,
            timestamp: archive.timestamp,
            messageCount: archive.messageCount,
          });
        } catch {
          // Skip corrupted files
        }
      }

      // Sort newest first
      sessions.sort((a, b) => b.timestamp - a.timestamp);
      return sessions;
    } catch {
      return [];
    }
  }

  /**
   * Load a specific session archive
   */
  async loadSession(sessionId: string): Promise<SessionArchive | null> {
    try {
      const raw = await fs.readFile(
        path.join(this.sessionsDir, `${sessionId}.json`),
        "utf-8"
      );
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  /**
   * Extract knowledge from a session archive
   * Heuristic-based extraction of important information
   */
  async extractKnowledge(archive: SessionArchive): Promise<ExtractedKnowledge[]> {
    const knowledge: ExtractedKnowledge[] = [];
    const messages = archive.messages;

    // Extract user goals/intents (from first user message)
    const firstUser = messages.find(m => m.role === "user");
    if (firstUser) {
      knowledge.push({
        type: "task-progress",
        content: `Session goal: ${firstUser.content.slice(0, 300)}`,
        importance: 7,
      });
    }

    // Extract decisions (look for keywords suggesting decisions)
    const decisionPatterns = [
      /decided to/i, /will implement/i, /plan to/i, /chosen/i,
      /concluded that/i, /agreed on/i, /settled on/i, /opted for/i,
    ];

    for (const msg of messages) {
      if (msg.role === "assistant") {
        const content = msg.content;
        
        // Look for decisions
        for (const pattern of decisionPatterns) {
          if (pattern.test(content)) {
            const match = content.match(new RegExp(`[^.]*${pattern.source}[^.]*\.`, "i"));
            if (match) {
              knowledge.push({
                type: "decision",
                content: match[0].slice(0, 300),
                importance: 8,
              });
            }
            break;
          }
        }

        // Look for findings (patterns suggesting discovery)
        if (/found that|discovered|learned that|turns out|realized that/i.test(content)) {
          const match = content.match(/[^.]*(?:found that|discovered|learned that|turns out|realized that)[^.]*\./i);
          if (match) {
            knowledge.push({
              type: "finding",
              content: match[0].slice(0, 300),
              importance: 7,
            });
          }
        }

        // Look for errors/fixes
        if (/error|bug|fixed|issue|solved|workaround/i.test(content)) {
          const match = content.match(/[^.]*(?:error|bug|fixed|issue|solved|workaround)[^.]*\./i);
          if (match) {
            knowledge.push({
              type: "error",
              content: match[0].slice(0, 300),
              importance: 9,
            });
          }
        }
      }
    }

    // Add summary if present
    if (archive.summary) {
      knowledge.push({
        type: "task-progress",
        content: `Session summary: ${archive.summary.slice(0, 400)}`,
        importance: 8,
      });
    }

    return knowledge;
  }

  /**
   * Import session knowledge into persistent memory
   */
  async importSession(sessionId?: string): Promise<{ imported: number; errors: string[] }> {
    const errors: string[] = [];
    let imported = 0;

    // If no session specified, get the most recent one from another agent
    if (!sessionId) {
      const sessions = await this.listArchivedSessions();
      // Find most recent session from another agent
      const otherAgentSession = sessions.find(s => s.agent !== config.AGENT_NAME);
      if (otherAgentSession) {
        sessionId = otherAgentSession.id;
      } else {
        return { imported: 0, errors: ["No sessions from other agents found"] };
      }
    }

    const archive = await this.loadSession(sessionId);
    if (!archive) {
      return { imported: 0, errors: [`Session ${sessionId} not found`] };
    }

    // Initialize persistent memory
    const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();

    // Extract knowledge
    const knowledge = await this.extractKnowledge(archive);

    // Store each piece as a memory entry
    for (const item of knowledge) {
      try {
        await persistentMemory.addEntry({
          category: item.type,
          content: item.content,
          tags: ["imported", archive.agentName, `session-${sessionId}`],
          importance: item.importance,
        });
        imported++;
      } catch (e: any) {
        errors.push(`Failed to store ${item.type}: ${e.message}`);
      }
    }

    return { imported, errors };
  }

  /**
   * Get a summary of available sessions for cold start
   */
  async getColdStartSummary(): Promise<string> {
    const sessions = await this.listArchivedSessions();
    if (sessions.length === 0) {
      return "No archived sessions available.";
    }

    const lines: string[] = [
      `Archived Sessions (${sessions.length} total):`,
      "",
    ];

    for (const session of sessions.slice(0, 5)) {
      const date = new Date(session.timestamp).toLocaleString();
      lines.push(`• ${session.agent} @ ${date} (${session.messageCount} messages)`);
    }

    if (sessions.length > 5) {
      lines.push(`... and ${sessions.length - 5} more`);
    }

    lines.push("");
    lines.push("Use session_import to extract knowledge from a session.");

    return lines.join("\n");
  }
}

// Singleton instance
export const sessionArchiveIntegration = new SessionArchiveIntegration();
