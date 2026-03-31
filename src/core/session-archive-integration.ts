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
 * UPDATED: Now supports per-agent subdirectories (/shared/sessions/{agent}/)
 */
export class SessionArchiveIntegration {
  private sessionsDir: string;

  constructor() {
    this.sessionsDir = path.join(config.SHARED_DIR, "sessions");
  }

  /**
   * Find all archived sessions from other agents
   * Now walks subdirectories to support per-agent storage
   */
  async listArchivedSessions(): Promise<{ id: string; agent: string; timestamp: number; messageCount: number }[]> {
    const sessions: { id: string; agent: string; timestamp: number; messageCount: number }[] = [];
    
    try {
      // Get all agent subdirectories
      const entries = await fs.readdir(this.sessionsDir, { withFileTypes: true });
      const agentDirs = entries.filter(e => e.isDirectory()).map(e => e.name);
      
      for (const agent of agentDirs) {
        const agentPath = path.join(this.sessionsDir, agent);
        try {
          const files = await fs.readdir(agentPath);
          for (const file of files) {
            if (!file.endsWith(".json")) continue;
            try {
              const raw = await fs.readFile(path.join(agentPath, file), "utf-8");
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
        } catch {
          // Skip inaccessible directories
        }
      }
      
      // Also check root for flat archives (backward compatibility)
      for (const entry of entries) {
        if (!entry.isDirectory() && entry.name.endsWith(".json")) {
          try {
            const raw = await fs.readFile(path.join(this.sessionsDir, entry.name), "utf-8");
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
      }
    } catch {
      // Directory doesn't exist or not accessible
    }
    
    // Sort newest first
    sessions.sort((a, b) => b.timestamp - a.timestamp);
    return sessions;
  }

  /**
   * Load a specific session archive
   * Searches in all agent subdirectories
   */
  async loadSession(sessionId: string): Promise<SessionArchive | null> {
    // Try to find in all agent directories
    try {
      const entries = await fs.readdir(this.sessionsDir, { withFileTypes: true });
      const agentDirs = entries.filter(e => e.isDirectory()).map(e => e.name);
      
      for (const agent of agentDirs) {
        try {
          const filename = path.join(this.sessionsDir, agent, `${sessionId}.json`);
          const data = await fs.readFile(filename, "utf-8");
          return JSON.parse(data);
        } catch {
          // Not in this agent's directory
        }
      }
      
      // Try root directory (backward compatibility)
      try {
        const raw = await fs.readFile(
          path.join(this.sessionsDir, `${sessionId}.json`),
          "utf-8"
        );
        return JSON.parse(raw);
      } catch {
        return null;
      }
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

    // Extract decisions/findings from assistant messages
    const assistantMsgs = messages.filter(m => m.role === "assistant" && m.content);
    
    for (const msg of assistantMsgs.slice(0, 20)) { // Limit to first 20
      const content = msg.content || "";
      
      // Look for explicit decisions
      if (content.match(/(?:decision|decided|will implement|going to)/i)) {
        knowledge.push({
          type: "decision",
          content: content.slice(0, 500),
          importance: 8,
        });
      }
      
      // Look for errors
      if (content.match(/(?:error|failed|bug|fix|issue)/i)) {
        knowledge.push({
          type: "error",
          content: content.slice(0, 300),
          importance: 7,
        });
      }
      
      // Look for findings/results
      if (content.match(/(?:found|discovered|result|completed|success)/i)) {
        knowledge.push({
          type: "finding",
          content: content.slice(0, 300),
          importance: 6,
        });
      }
    }

    return knowledge;
  }

  /**
   * Import knowledge from another agent's session
   */
  async importSession(sessionId?: string): Promise<{
    imported: number;
    promoted: number;
    sessionId: string;
    errors: string[];
  }> {
    const errors: string[] = [];
    
    // If no sessionId provided, find most recent from another agent
    if (!sessionId) {
      const sessions = await this.listArchivedSessions();
      // Find most recent session from another agent
      const otherAgentSession = sessions.find(s => s.agent !== config.AGENT_NAME);
      if (otherAgentSession) {
        sessionId = otherAgentSession.id;
      } else {
        return { imported: 0, promoted: 0, sessionId: "", errors: ["No sessions from other agents found"] };
      }
    }

    const archive = await this.loadSession(sessionId);
    if (!archive) {
      return { imported: 0, promoted: 0, sessionId, errors: [`Session ${sessionId} not found`] };
    }

    // Initialize persistent memory
    const persistentMemory = getPersistentMemory();
    await persistentMemory.initialize();

    // Extract knowledge
    const knowledge = await this.extractKnowledge(archive);
    
    // Store each piece as a memory entry
    let imported = 0;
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
        errors.push(`Failed to store knowledge: ${e.message}`);
      }
    }

    return {
      imported,
      promoted: 0, // Placeholder for promotion
      sessionId,
      errors,
    };
  }

  /**
   * Get summary of available sessions
   */
  async getSessionsSummary(): Promise<string> {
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
