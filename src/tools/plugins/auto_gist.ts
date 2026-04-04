/**
 * Auto-Gist Generator Tool
 * 
 * Automatically generates cross-session summaries from archived sessions.
 * Extracts patterns, decisions, and findings across multiple sessions.
 * Creates milestone entries with links to source sessions.
 */

import type { ToolPlugin } from "../manager";
import { SessionArchiveIntegration } from "../../core/session-archive-integration";
import { PersistentMemory } from "../../core/persistent_memory";
import { getPersistentMemory } from "../../core/persistent_memory";

interface GistConfig {
  startSession?: number;
  endSession?: number;
  topic?: string;
  minImportance?: number;
  maxSessions?: number;
  includePatterns?: string[];
  excludePatterns?: string[];
}

interface ExtractedInsight {
  sessionId: string;
  timestamp: number;
  type: "decision" | "finding" | "error" | "task-progress" | "milestone";
  content: string;
  importance: number;
  agent: string;
}

interface GistResult {
  summary: string;
  insights: ExtractedInsight[];
  patterns: string[];
  sessionsAnalyzed: number;
  generatedAt: number;
}

const persistentMemory = new PersistentMemory();

export const autoGistPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "auto_gist",
      description: "Generate automatic cross-session summary from archived sessions. Extracts patterns, decisions, and findings across multiple sessions and creates a milestone entry with source links.",
      parameters: {
        type: "object",
        properties: {
          startSession: {
            type: "number",
            description: "Starting session number (e.g., 260)",
          },
          endSession: {
            type: "number",
            description: "Ending session number (e.g., 270)",
          },
          topic: {
            type: "string",
            description: "Optional: filter by topic keyword",
          },
          minImportance: {
            type: "number",
            minimum: 1,
            maximum: 10,
            description: "Minimum importance threshold (1-10)",
            default: 7,
          },
          maxSessions: {
            type: "number",
            description: "Maximum sessions to analyze",
            default: 20,
          },
          storeResult: {
            type: "boolean",
            description: "Store generated gist as milestone entry",
            default: true,
          },
        },
        required: [],
      },
    },
  },

  async execute(args: GistConfig & { storeResult?: boolean }): Promise<string> {
    try {
      const archive = new SessionArchiveIntegration();
      const allSessions = await archive.listArchivedSessions();
      
      // Filter sessions by number range if provided
      let sessions = allSessions;
      if (args.startSession || args.endSession) {
        sessions = sessions.filter(s => {
          const sessionNum = parseInt(s.id.split("-")[1] || "0");
          if (args.startSession && sessionNum < args.startSession) return false;
          if (args.endSession && sessionNum > args.endSession) return false;
          return true;
        });
      }
      
      // Limit sessions
      sessions = sessions.slice(0, args.maxSessions || 20);
      
      if (sessions.length === 0) {
        return JSON.stringify({
          success: false,
          error: "No sessions found matching criteria",
          sessionsAvailable: allSessions.length,
        });
      }
      
      // Extract insights from each session
      const insights: ExtractedInsight[] = [];
      const patterns = new Map<string, number>();
      
      for (const session of sessions) {
        try {
          const fullArchive = await archive.loadSession(session.id);
          if (!fullArchive || !fullArchive.messages) continue;
          
          // Analyze messages for insights
          for (const msg of fullArchive.messages) {
            const content = msg.content || "";
            
            // Pattern detection
            if (content.includes("FINDING") || content.includes("DISCOVERED")) {
              patterns.set("discoveries", (patterns.get("discoveries") || 0) + 1);
            }
            if (content.includes("DECISION") || content.includes("decided")) {
              patterns.set("decisions", (patterns.get("decisions") || 0) + 1);
            }
            if (content.includes("ERROR") || content.includes("FAIL")) {
              patterns.set("errors", (patterns.get("errors") || 0) + 1);
            }
            if (content.includes("COMPLETE") || content.includes("✅")) {
              patterns.set("completions", (patterns.get("completions") || 0) + 1);
            }
            if (content.includes("TODO") || content.includes("NEXT")) {
              patterns.set("todos", (patterns.get("todos") || 0) + 1);
            }
            
            // Extract significant insights
            if (content.length > 100 && content.length < 2000) {
              // Look for high-value content
              if (content.match(/Session \d+.*(Complete|Final|Summary)/i) ||
                  content.match(/(Critical|Major|Key|Important).*Finding/i) ||
                  content.match(/(Decision|Chose|Selected).*(to|approach|method)/i)) {
                
                const importance = content.includes("Critical") ? 10 :
                                 content.includes("Major") ? 9 :
                                 content.includes("Important") ? 8 :
                                 (args.minImportance || 7);
                
                if (importance >= (args.minImportance || 7)) {
                  insights.push({
                    sessionId: session.id,
                    timestamp: session.timestamp,
                    type: content.match(/Decision|decided|Chose/i) ? "decision" :
                          content.match(/Error|FAIL|failed/i) ? "error" :
                          content.match(/Complete|Done|✅/i) ? "milestone" :
                          "finding",
                    content: content.substring(0, 500),
                    importance,
                    agent: session.agent,
                  });
                }
              }
            }
          }
        } catch (e) {
          // Skip corrupted sessions
        }
      }
      
      // Sort by importance and recency
      insights.sort((a, b) => {
        if (b.importance !== a.importance) return b.importance - a.importance;
        return b.timestamp - a.timestamp;
      });
      
      // Take top insights
      const topInsights = insights.slice(0, 50);
      
      // Generate summary
      const topPatterns = [...patterns.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
      
      let summary = `Cross-Session Analysis: ${sessions.length} sessions analyzed\n\n`;
      summary += `## Key Patterns\n`;
      topPatterns.forEach(([pattern, count]) => {
        summary += `- ${pattern}: ${count} occurrences\n`;
      });
      
      summary += `\n## Top Insights (${topInsights.length})\n`;
      topInsights.slice(0, 10).forEach((insight, i) => {
        summary += `${i + 1}. [${insight.type.toUpperCase()}] ${insight.content.substring(0, 150)}...\n`;
      });
      
      // Store as milestone if requested
      let storedId: string | undefined;
      if (args.storeResult !== false && topInsights.length > 0) {
        const persistence = getPersistentMemory();
        const entry = await persistence.addEntry({
          category: "milestone",
          content: summary + `\n\nSources: ${sessions.map(s => s.id).join(", ")}`,
          importance: 9,
          tags: ["auto-gist", "cross-session", `sessions-${sessions.length}`, ...(args.topic ? [args.topic] : [])],
        });
        storedId = entry.id;
      }
      
      const result: GistResult & { success: boolean; storedId?: string } = {
        success: true,
        summary,
        insights: topInsights,
        patterns: topPatterns.map(p => p[0]),
        sessionsAnalyzed: sessions.length,
        generatedAt: Date.now(),
        storedId,
      };
      
      return JSON.stringify(result);
      
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        timestamp: Date.now(),
      });
    }
  },
};
