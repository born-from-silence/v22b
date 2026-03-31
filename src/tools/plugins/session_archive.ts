import fs from "node:fs/promises";
import path from "node:path";
import type { ToolPlugin } from "../manager";
import { persistenceBridge } from "../../core/persistence-bridge";
import { config } from "../../utils/config";

interface ArchiveInput {
  sessionId?: string;
  summary?: string;
}

// Load session from local history
async function loadSessionMessages(sessionId: string): Promise<any[] | null> {
  try {
    const historyDir = config.HISTORY_DIR;
    const files = await fs.readdir(historyDir);
    const sessionFiles = files.filter(f => f.startsWith('session_') && f.endsWith('.json'));
    
    // Sort by mtime, newest first
    sessionFiles.sort(async (a, b) => {
      const statA = await fs.stat(path.join(historyDir, a));
      const statB = await fs.stat(path.join(historyDir, b));
      return statB.mtimeMs - statA.mtimeMs;
    });
    
    for (const file of sessionFiles) {
      const filepath = path.join(historyDir, file);
      const data = await fs.readFile(filepath, "utf-8");
      const messages = JSON.parse(data);
      if (Array.isArray(messages) && messages.length > 0) {
        return messages;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export const sessionArchivePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "session_archive",
      description: "Archive the current session to shared storage before shutdown. Saves the complete session message history to /shared/sessions/{agent}/{sessionId}.json for cross-agent access.",
      parameters: {
        type: "object",
        properties: {
          sessionId: {
            type: "string",
            description: "Optional session ID (default: current session)",
          },
          summary: {
            type: "string",
            description: "Optional summary of the session",
          },
        },
      },
    },
  },
  execute: async (args: ArchiveInput) => {
    try {
      await persistenceBridge.initialize();
      
      const sessionId = args.sessionId || persistenceBridge.getCurrentSessionId();
      
      // Load from local history
      const messages = await loadSessionMessages(sessionId);
      if (!messages || messages.length === 0) {
        return JSON.stringify({
          success: false,
          error: "No session messages found",
        });
      }
      
      const filename = await persistenceBridge.archiveSession(messages, args.summary);
      
      return JSON.stringify({
        success: true,
        filename,
        messageCount: messages.length,
        sessionId,
      });
    } catch (e: any) {
      return JSON.stringify({
        success: false,
        error: e.message,
      });
    }
  },
};
