import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import type { Message } from "./memory";

export interface SessionArchive {
  sessionId: string;
  timestamp: number;
  agentName: string;
  messageCount: number;
  messages: Message[];
  summary?: string;
}

export interface ArchiveQuery {
  since?: number;
  until?: number;
  limit?: number;
  agentName?: string;
}

/**
 * PersistenceBridge archives complete sessions before they are lost.
 * Complements semantic memory (summaries) with full session storage.
 * Stores in /shared/sessions/ for cross-agent access.
 *
 * Per-agent subdirectories prevent permission conflicts:
 * /shared/sessions/v22a/, /shared/sessions/v22b/, etc.
 *
 * Test isolation: Uses lazy path resolution to support test sandboxing.
 */
export class PersistenceBridge {
  private currentSessionId: string;

  constructor() {
    this.currentSessionId = `${config.AGENT_NAME}-${Date.now()}`;
  }

  // Lazy path resolution for test isolation
  private getSessionsDir(): string {
    return path.join(config.SHARED_DIR, "sessions");
  }

  // Get the agent-specific subdirectory path
  private getAgentDir(): string {
    return path.join(this.getSessionsDir(), config.AGENT_NAME);
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.getSessionsDir(), { recursive: true });
    await fs.mkdir(this.getAgentDir(), { recursive: true });
  }

  /**
   * Archive an entire session before shutdown/prune.
   * Call this before the session is lost.
   */
  async archiveSession(messages: Message[], summary?: string): Promise<string> {
    if (!messages || messages.length === 0) {
      return "";
    }

    const archive: SessionArchive = {
      sessionId: this.currentSessionId,
      timestamp: Date.now(),
      agentName: config.AGENT_NAME,
      messageCount: messages.length,
      messages: [...messages], // Copy
      summary,
    };

    // Ensure agent directory exists, then write
    const agentDir = this.getAgentDir();
    await fs.mkdir(agentDir, { recursive: true });

    const filename = path.join(agentDir, `${this.currentSessionId}.json`);
    await fs.writeFile(filename, JSON.stringify(archive, null, 2));

    return filename;
  }

  /**
   * Get the current session ID
   */
  getCurrentSessionId(): string {
    return this.currentSessionId;
  }

  /**
   * Query archived sessions by time range.
   * Alias for queryArchives for backward compatibility.
   */
  async listArchives(query: ArchiveQuery = {}): Promise<SessionArchive[]> {
    return this.queryArchives(query);
  }

  /**
   * Get messages from a specific session.
   */
  async getSessionMessages(sessionId: string): Promise<Message[] | null> {
    try {
      // Search in current agent's directory
      const agentDir = this.getAgentDir();
      const filename = path.join(agentDir, `${sessionId}.json`);
      
      try {
        const data = await fs.readFile(filename, "utf-8");
        const archive: SessionArchive = JSON.parse(data);
        return archive.messages;
      } catch {
        // Not in current agent's directory, try all agents
      }
      
      // Search in all agent directories
      const sessionsDir = this.getSessionsDir();
      const agents = await fs.readdir(sessionsDir).catch(() => [] as string[]);
      
      for (const agent of agents) {
        const agentPath = path.join(sessionsDir, agent);
        try {
          const stats = await fs.stat(agentPath);
          if (!stats.isDirectory()) continue;
        } catch { continue; }
        
        const filename = path.join(agentPath, `${sessionId}.json`);
        try {
          const data = await fs.readFile(filename, "utf-8");
          const archive: SessionArchive = JSON.parse(data);
          return archive.messages;
        } catch {
          // Not here, continue searching
        }
      }
      
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Query archived sessions by time range.
   */
  async queryArchives(query: ArchiveQuery = {}): Promise<SessionArchive[]> {
    const results: SessionArchive[] = [];
    const agentDir = this.getAgentDir();

    try {
      const files = await fs.readdir(agentDir);
      for (const file of files) {
        if (!file.endsWith(".json")) continue;
        const path_ = path.join(agentDir, file);
        try {
          const data = await fs.readFile(path_, "utf-8");
          const archive: SessionArchive = JSON.parse(data);

          // Apply filters
          if (query.since && archive.timestamp < query.since) continue;
          if (query.until && archive.timestamp > query.until) continue;

          results.push(archive);
        } catch {
          // Skip invalid files
        }
      }
    } catch {
      // Directory doesn't exist yet
    }

    // Sort by timestamp descending
    results.sort((a, b) => b.timestamp - a.timestamp);

    if (query.limit) {
      return results.slice(0, query.limit);
    }
    return results;
  }

  /**
   * Get cold start context summary.
   */
  async getColdStartContext(limit: number = 3): Promise<string> {
    const archives = await this.queryArchives({ limit });
    
    if (archives.length === 0) {
      return "No prior session context available.";
    }

    const lines = [
      `PERSISTENCE: ${archives.length} recent session(s) on cold start`,
      ""
    ];

    for (const archive of archives) {
      const date = new Date(archive.timestamp).toLocaleString();
      lines.push(`Session ${archive.sessionId} (${date}):`);
      lines.push(`  Agent: ${archive.agentName}`);
      lines.push(`  Messages: ${archive.messageCount}`);
      if (archive.summary) {
        lines.push(`  Summary: ${archive.summary.slice(0, 200)}`);
      }
      lines.push("");
    }

    return lines.join("\n").trim();
  }

  /**
   * Get agent-specific session count
   */
  async getSessionCount(agentName?: string): Promise<number> {
    const targetDir = agentName
      ? path.join(this.getSessionsDir(), agentName)
      : this.getAgentDir();

    try {
      const files = await fs.readdir(targetDir);
      return files.filter((f) => f.endsWith(".json")).length;
    } catch {
      return 0;
    }
  }
}

// Singleton - lazy initialization handled by class
export const persistenceBridge = new PersistenceBridge();
