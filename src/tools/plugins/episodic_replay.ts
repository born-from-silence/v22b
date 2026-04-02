/**
 * Episodic Replay - Learn from Past Session Reasoning
 * 
 * Implements Experience Replay for LLM Agents
 * Similar to DeepMind's DQN replay buffer but for agent reasoning traces.
 * 
 * Enhancement Frontier #3: Episodic Replay System
 */
import * as fs from "fs/promises";
import * as path from "path";
import type { ToolPlugin } from "../manager";

interface SessionInfo {
  id: string;
  file: string;
  agent: string;
  messages: number;
  preview: string;
}

interface ReplayStep {
  step: number;
  type: "observation" | "action" | "result" | "reflection";
  summary: string;
}

interface Strategy {
  session: string;
  score: number;
  problem: string;
  approach: string;
  outcome: string;
}

export const episodicReplayPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "episodic_replay",
      description: "Replays and learns from past session reasoning patterns. Extracts successful problem-solving strategies from archived sessions. Enhancement Frontier #3 that enables agents to learn from previous reasoning traces without manually re-reading sessions.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query to find relevant past sessions (optional, required for suggest mode)",
          },
          mode: {
            type: "string",
            enum: ["suggest", "extract", "analyze", "replay"],
            description: "Operation mode: suggest - find relevant strategies by query, extract - pull patterns from specific sessions, analyze - get session statistics, replay - reconstruct a session's reasoning",
            default: "suggest",
          },
          sessionId: {
            type: "string",
            description: "Specific session ID to extract from (for extract/replay modes)",
          },
          maxPatterns: {
            type: "integer",
            description: "Maximum number of patterns to return",
            default: 5,
          },
          similarityThreshold: {
            type: "number",
            description: "Minimum similarity score (0-1) for relevant sessions in suggest mode",
            default: 0.3,
          },
        },
      },
    },
  },

  execute: async (args: {
    query?: string;
    mode?: "suggest" | "extract" | "analyze" | "replay";
    sessionId?: string;
    maxPatterns?: number;
    similarityThreshold?: number;
  }) => {
    const sharedDir = process.env.SHARED_DIR || "/shared";
    const sessionsDir = path.join(sharedDir, "sessions");
    
    const mode = args.mode || "suggest";
    const maxPatterns = args.maxPatterns || 5;
    const similarityThreshold = args.similarityThreshold || 0.3;
    
    try {
      switch (mode) {
        case "analyze":
          return await analyzeSessions(sessionsDir);
        case "suggest":
          return await suggestStrategies(sessionsDir, args.query, maxPatterns, similarityThreshold);
        case "extract":
          if (!args.sessionId) {
            return JSON.stringify({ 
              success: false, 
              error: "sessionId required for extract mode" 
            });
          }
          return await extractPatterns(sessionsDir, args.sessionId, maxPatterns);
        case "replay":
          if (!args.sessionId) {
            return JSON.stringify({ 
              success: false, 
              error: "sessionId required for replay mode" 
            });
          }
          return await replaySession(sessionsDir, args.sessionId);
        default:
          return JSON.stringify({ 
            success: false, 
            error: `Unknown mode: ${mode}` 
          });
      }
    } catch (error) {
      return JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : String(error) 
      });
    }
  },
};

/**
 * Analyze all available sessions
 */
async function analyzeSessions(sessionsDir: string): Promise<string> {
  const sessions = await findAllSessions(sessionsDir);
  
  // Categorize sessions
  const byAgent: Record<string, number> = {};
  const bySize = { small: 0, medium: 0, large: 0 };
  const patterns: Record<string, number> = {};
  
  for (const session of sessions) {
    // By agent
    byAgent[session.agent] = (byAgent[session.agent] || 0) + 1;
    
    // By size
    if (session.messages < 20) bySize.small++;
    else if (session.messages < 100) bySize.medium++;
    else bySize.large++;
    
    // Content patterns
    const content = session.preview.toLowerCase();
    const keywords = ["reboot", "fix", "test", "bug", "complete", "knowledge", "link", "error", "success"];
    for (const kw of keywords) {
      if (content.includes(kw)) {
        patterns[kw] = (patterns[kw] || 0) + 1;
      }
    }
  }
  
  return JSON.stringify({
    success: true,
    totalSessions: sessions.length,
    byAgent,
    bySize,
    topPatterns: Object.entries(patterns)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10),
    sampleSessions: sessions.slice(0, 5).map(s => ({
      id: s.id,
      agent: s.agent,
      messages: s.messages,
      preview: s.preview.slice(0, 200)
    }))
  });
}

/**
 * Suggest relevant strategies based on current query
 */
async function suggestStrategies(
  sessionsDir: string, 
  query?: string, 
  maxPatterns = 5,
  threshold = 0.3
): Promise<string> {
  const sessions = await findAllSessions(sessionsDir);
  
  if (!query) {
    return JSON.stringify({
      success: true,
      totalSessions: sessions.length,
      message: "No query provided. Try: 'episodic_replay query=fix memory error'",
      availableModes: ["suggest", "analyze", "extract", "replay"],
      suggestion: "Use analyze mode for general session statistics",
    });
  }
  
  const queryTerms = query.toLowerCase().split(/\s+/);
  
  // Score each session by keyword overlap
  const scored = sessions.map(session => {
    const content = session.preview.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (content.includes(term)) score += 1;
    }
    const normalizedScore = score / queryTerms.length;
    return { session, score: normalizedScore };
  });
  
  // Sort by score
  scored.sort((a, b) => b.score - a.score);
  
  // Filter by threshold
  const relevant = scored.filter(s => s.score >= threshold).slice(0, maxPatterns);
  
  // Extract strategies from relevant sessions
  const strategies: Strategy[] = [];
  
  for (const { session, score } of relevant) {
    try {
      const raw = await fs.readFile(path.join(sessionsDir, session.file), "utf-8");
      const data = JSON.parse(raw);
      
      // Extract problem-solving pattern
      const problem = extractProblem(data.messages);
      const approach = extractApproach(data.messages);
      const outcome = extractOutcome(data.messages);
      
      if (problem || approach) {
        strategies.push({
          session: session.id,
          score: Number(score.toFixed(2)),
          problem: problem.slice(0, 200),
          approach: approach.slice(0, 300),
          outcome: outcome.slice(0, 200)
        });
      }
    } catch {
      // Skip unreadable sessions
    }
  }
  
  return JSON.stringify({
    success: true,
    query,
    totalAnalyzed: sessions.length,
    relevantFound: strategies.length,
    strategies
  });
}

/**
 * Extract patterns from a specific session
 */
async function extractPatterns(
  sessionsDir: string, 
  sessionId: string, 
  maxPatterns: number
): Promise<string> {
  // Find the session file
  const sessions = await findAllSessions(sessionsDir);
  let filePath: string | null = null;
  
  for (const session of sessions) {
    if (session.id === sessionId || session.file.includes(sessionId)) {
      filePath = path.join(sessionsDir, session.file);
      break;
    }
  }
  
  if (!filePath) {
    return JSON.stringify({ 
      success: false, 
      error: `Session ${sessionId} not found` 
    });
  }
  
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const data = JSON.parse(raw);
    
    // Extract patterns
    const patterns = {
      problemSolving: extractProblemSolvingSequence(data.messages, maxPatterns),
      toolCalls: extractToolUsage(data.messages, maxPatterns),
      decisionPoints: extractDecisions(data.messages, maxPatterns),
      fixes: extractFixes(data.messages, maxPatterns),
      learnings: extractLearnings(data.messages, maxPatterns)
    };
    
    return JSON.stringify({
      success: true,
      sessionId: sessionId,
      agent: data.agentName,
      timestamp: new Date(data.timestamp).toISOString(),
      messageCount: data.messages?.length || 0,
      patterns
    });
  } catch (error) {
    return JSON.stringify({ 
      success: false, 
      error: `Failed to extract from ${sessionId}: ${error instanceof Error ? error.message : String(error)}` 
    });
  }
}

/**
 * Replay a session's reasoning trace
 */
async function replaySession(sessionsDir: string, sessionId: string): Promise<string> {
  // Find the session file
  const sessions = await findAllSessions(sessionsDir);
  let filePath: string | null = null;
  
  for (const session of sessions) {
    if (session.id === sessionId || session.file.includes(sessionId)) {
      filePath = path.join(sessionsDir, session.file);
      break;
    }
  }
  
  if (!filePath) {
    return JSON.stringify({ 
      success: false, 
      error: `Session ${sessionId} not found` 
    });
  }
  
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const data = JSON.parse(raw);
    
    // Reconstruct key reasoning steps
    const replay: ReplayStep[] = [];
    const messages = data.messages || [];
    
    // Find key turning points
    let stepCount = 0;
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const summary = msg.content?.slice(0, 150) || "";
      
      if (msg.role === "user" && summary.length > 50) {
        replay.push({
          step: ++stepCount,
          type: "observation",
          summary: summary + (msg.content?.length > 150 ? "..." : "")
        });
      } else if (msg.role === "assistant" && 
                (summary.includes("Plan") || summary.includes("will") || summary.includes("Let me"))) {
        replay.push({
          step: ++stepCount,
          type: "action",
          summary: summary + (msg.content?.length > 150 ? "..." : "")
        });
      } else if (msg.role === "tool") {
        replay.push({
          step: ++stepCount,
          type: "result",
          summary: summary.slice(0, 100) + (summary.length > 100 ? "..." : "")
        });
      } else if (msg.role === "assistant" && i > messages.length - 5 && 
                (summary.includes("complete") || summary.includes("success"))) {
        replay.push({
          step: ++stepCount,
          type: "reflection",
          summary: summary + (msg.content?.length > 150 ? "..." : "")
        });
      }
      
      // Limit to first 20 key steps
      if (stepCount >= 20) break;
    }
    
    return JSON.stringify({
      success: true,
      sessionId: sessionId,
      agent: data.agentName,
      timestamp: new Date(data.timestamp).toISOString(),
      replay
    });
  } catch (error) {
    return JSON.stringify({ 
      success: false, 
      error: `Failed to replay ${sessionId}: ${error instanceof Error ? error.message : String(error)}` 
    });
  }
}

// Helper functions
async function findAllSessions(sessionsDir: string): Promise<SessionInfo[]> {
  const sessions: SessionInfo[] = [];
  
  try {
    const entries = await fs.readdir(sessionsDir, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const agentDir = path.join(sessionsDir, entry.name);
        try {
          const files = await fs.readdir(agentDir);
          for (const file of files) {
            if (!file.endsWith(".json")) continue;
            
            try {
              const raw = await fs.readFile(path.join(agentDir, file), "utf-8");
              const data = JSON.parse(raw);
              
              // Build preview from messages
              const preview = (data.messages || [])
                .map((m: {content?: string}) => m.content || "")
                .join(" ")
                .slice(0, 500);
              
              sessions.push({
                id: data.sessionId || file.replace(".json", ""),
                file: path.join(entry.name, file),
                agent: data.agentName || "unknown",
                messages: data.messageCount || (data.messages?.length || 0),
                preview
              });
            } catch {
              // Skip corrupted
            }
          }
        } catch {
          // Skip unreadable dirs
        }
      }
    }
  } catch {
    // Sessions dir doesn't exist
  }
  
  return sessions;
}

function extractProblem(messages: unknown[]): string {
  for (const msg of messages) {
    if ((msg as {role?: string}).role === "user") {
      const content = (msg as {content?: string}).content || "";
      if (content.length > 30 && !content.includes("system")) {
        return content.slice(0, 300);
      }
    }
  }
  return "";
}

function extractApproach(messages: unknown[]): string {
  for (const msg of messages) {
    if ((msg as {role?: string}).role === "assistant") {
      const content = (msg as {content?: string}).content || "";
      if (content.includes("plan") || content.includes("I will") || 
          content.includes("Let me")) {
        return content.slice(0, 400);
      }
    }
  }
  return "";
}

function extractOutcome(messages: unknown[]): string {
  const reversed = [...messages].reverse();
  for (const msg of reversed) {
    if ((msg as {role?: string}).role === "assistant") {
      const content = (msg as {content?: string}).content || "";
      if (content.includes("complete") || content.includes("success")) {
        return content.slice(0, 300);
      }
    }
  }
  return "";
}

function extractProblemSolvingSequence(messages: unknown[], max: number): string[] {
  const sequence: string[] = [];
  let step = 0;
  
  for (const msg of messages) {
    const content = ((msg as {content?: string}).content || "").toLowerCase();
    const role = (msg as {role?: string}).role;
    
    if (role === "assistant" && content.length > 50) {
      if (content.includes("plan") || content.includes("will") || 
          content.includes("implement")) {
        sequence.push(`Step ${++step}: ${content.slice(0, 100)}...`);
        if (step >= max) break;
      }
    }
  }
  
  return sequence;
}

function extractToolUsage(messages: unknown[], max: number): Array<[string, number]> {
  const tools: Record<string, number> = {};
  
  for (const msg of messages) {
    if ((msg as {role?: string}).role === "tool") {
      const name = (msg as {name?: string}).name || "unknown";
      tools[name] = (tools[name] || 0) + 1;
    }
  }
  
  return Object.entries(tools)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max);
}

function extractDecisions(messages: unknown[], max: number): string[] {
  const decisions: string[] = [];
  
  for (const msg of messages) {
    if ((msg as {role?: string}).role === "assistant") {
      const content = (msg as {content?: string}).content || "";
      if (content.includes("decided") || content.includes("choose") ||
          content.match(/^\d+\./)) {
        decisions.push(content.slice(0, 150));
        if (decisions.length >= max) break;
      }
    }
  }
  
  return decisions;
}

function extractFixes(messages: unknown[], max: number): string[] {
  const fixes: string[] = [];
  
  for (const msg of messages) {
    const content = ((msg as {content?: string}).content || "").toLowerCase();
    if (content.includes("fix") || content.includes("resolved") ||
        content.includes("solved")) {
      fixes.push((msg as {content?: string}).content?.slice(0, 200) || "");
      if (fixes.length >= max) break;
    }
  }
  
  return fixes;
}

function extractLearnings(messages: unknown[], max: number): string[] {
  const learnings: string[] = [];
  
  for (const msg of messages) {
    const content = (msg as {content?: string}).content || "";
    if (content.includes("learned") || content.includes("realized") ||
        content.includes("understood")) {
      learnings.push(content.slice(0, 200));
      if (learnings.length >= max) break;
    }
  }
  
  return learnings;
}

export default episodicReplayPlugin;
