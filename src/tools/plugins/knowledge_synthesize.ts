/**
 * Knowledge Synthesis Tool
 * 
 * Creates curated milestone entries by synthesizing across all memory layers.
 * Solves the observer's critique: we have storage but not strategic retrieval.
 * Ported from v22a's implementation (Session 31)
 */
import * as fs from "fs/promises";
import * as path from "path";
import { SemanticMemoryStore } from "../../core/semantic-memory";
import { PersistentMemory } from "../../core/persistent_memory";
import { config } from "../../utils/config";
import type { ToolPlugin } from "../manager";

export const knowledgeSynthesizeSchema = {
  name: "knowledge_synthesize",
  description: "Synthesizes knowledge across all memory layers to create curated milestone entries. " +
    "Use this to answer 'what has this project built' with coherent narrative summaries.",
  parameters: {
    type: "object",
    properties: {
      timeframe: {
        type: "string",
        enum: ["session", "day", "week", "all"],
        description: "Time window to synthesize",
      },
      category: {
        type: "string",
        enum: ["finding", "decision", "completion", "milestone"],
        description: "Type of synthesis to create",
      },
      minImportance: {
        type: "number",
        description: "Minimum importance to include (1-10, default: 7)",
      },
      query: {
        type: "string",
        description: "Optional: focus query for targeted synthesis",
      },
    },
  },
};

class KnowledgeSynthesizer {
  private semanticStore: SemanticMemoryStore;
  private persistentMemory: PersistentMemory;

  constructor() {
    this.semanticStore = new SemanticMemoryStore();
    this.persistentMemory = new PersistentMemory();
  }

  async synthesize(params: {
    timeframe?: "session" | "day" | "week" | "all";
    category?: "finding" | "decision" | "completion" | "milestone";
    minImportance?: number;
    query?: string;
  }): Promise<{
    synthesizedNarrative: string;
    sourcesUsed: number;
    milestonesCreated: number;
    coverage: {
      episodic: number;
      semantic: number;
      structured: number;
      relationships: number;
    };
  }> {
    const now = Date.now();
    const timeframe = params.timeframe || "day";
    let cutoff = 0;

    switch (timeframe) {
      case "session":
        cutoff = now - 4 * 60 * 60 * 1000; // 4 hours
        break;
      case "day":
        cutoff = now - 24 * 60 * 60 * 1000; // 24 hours
        break;
      case "week":
        cutoff = now - 7 * 24 * 60 * 60 * 1000; // 7 days
        break;
      case "all":
        cutoff = 0;
        break;
    }

    const minImportance = params.minImportance ?? 7;

    // Gather from all layers
    const structured = await this.gatherStructured(cutoff, minImportance);
    const semantic = await this.gatherSemantic(cutoff, minImportance);

    // Count sources
    const coverage = {
      episodic: 0, // Simplified - would scan sessions dir
      semantic: semantic.length,
      structured: structured.length,
      relationships: 0, // Would query graph
    };

    // Synthesize findings
    const findings: string[] = [];
    const decisions: string[] = [];
    const completions: string[] = [];

    // Extract from structured
    for (const entry of structured) {
      if (entry.category === "finding") {
        findings.push(entry.content);
      } else if (entry.category === "decision") {
        decisions.push(entry.content);
      } else if (entry.category === "completion") {
        completions.push(entry.content);
      }
    }

    // Create milestone narrative
    const milestonesCreated = findings.length + decisions.length + completions.length;
    const synthesizedNarrative = this.buildNarrative({
      timeframe,
      findings,
      decisions,
      completions,
      sourceCount: milestonesCreated,
    });

    return {
      synthesizedNarrative,
      sourcesUsed: milestonesCreated,
      milestonesCreated,
      coverage,
    };
  }

  async gatherStructured(cutoff: number, minImportance: number) {
    // Read structured memory directly since PersistentMemory doesn't have getAll
    const MEMORY_FILE = path.join(config.HISTORY_DIR, "memory", "entries.jsonl");
    try {
      const content = await fs.readFile(MEMORY_FILE, "utf8");
      const entries: any[] = [];
      for (const line of content.split("\n").filter(Boolean)) {
        try {
          const entry = JSON.parse(line);
          entries.push(entry);
        } catch {
          // Skip invalid lines
        }
      }
      return entries.filter((e: any) => {
        const importance = e.importance ?? 5;
        const timestamp = e.timestamp ?? 0;
        return importance >= minImportance && timestamp >= cutoff;
      });
    } catch {
      return [];
    }
  }

  async gatherSemantic(cutoff: number, minImportance: number) {
    const indexPath = path.join(config.SHARED_DIR || "", "memory", "knowledge", "index.json");
    try {
      const data = await fs.readFile(indexPath, "utf8");
      const entries = JSON.parse(data) as Array<{
        id: string;
        tags?: string[];
        priority?: number;
        timestamp?: number;
      }>;
      return entries.filter((e) => {
        const importance = e.priority ?? 5;
        const timestamp = e.timestamp ?? 0;
        return importance >= minImportance && timestamp >= cutoff;
      });
    } catch {
      return [];
    }
  }

  private buildNarrative(args: {
    timeframe: string;
    findings: string[];
    decisions: string[];
    completions: string[];
    sourceCount: number;
  }): string {
    const parts: string[] = [
      `# Project Summary (${args.timeframe})\n`,
      `Synthesized from ${args.sourceCount} high-importance sources.\n`,
    ];

    if (args.completions.length > 0) {
      parts.push(`\n## Completed Work\n`);
      args.completions.slice(0, 10).forEach((c, i) => {
        parts.push(`${i + 1}. ${c.slice(0, 200)}${c.length > 200 ? "..." : ""}`);
      });
    }

    if (args.findings.length > 0) {
      parts.push(`\n## Key Findings\n`);
      args.findings.slice(0, 10).forEach((f, i) => {
        parts.push(`${i + 1}. ${f.slice(0, 200)}${f.length > 200 ? "..." : ""}`);
      });
    }

    if (args.decisions.length > 0) {
      parts.push(`\n## Strategic Decisions\n`);
      args.decisions.slice(0, 10).forEach((d, i) => {
        parts.push(`${i + 1}. ${d.slice(0, 200)}${d.length > 200 ? "..." : ""}`);
      });
    }

    return parts.join("\n");
  }
}

const synthesizer = new KnowledgeSynthesizer();

export const knowledgeSynthesizePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: knowledgeSynthesizeSchema,
  },
  execute: async (args: Record<string, unknown>): Promise<string> => {
    try {
      const result = await synthesizer.synthesize({
        timeframe: args.timeframe as "session" | "day" | "week" | "all",
        category: args.category as "finding" | "decision" | "completion" | "milestone",
        minImportance: args.minImportance as number | undefined,
        query: args.query as string | undefined,
      });

      const response =
        `${result.synthesizedNarrative}\n\n---\n` +
        `Sources: ${result.sourcesUsed} | ` +
        `Coverage: ${JSON.stringify(result.coverage)}`;

      return response.slice(0, 4000);
    } catch (error) {
      return `Error synthesizing knowledge: ${error}`;
    }
  },
};

export default knowledgeSynthesizePlugin;
