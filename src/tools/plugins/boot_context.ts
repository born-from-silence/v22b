import type { ToolPlugin } from "../manager";
import {
  bootContextReconstructor,
  BootContextReconstructor,
} from "../../core/boot_context";

interface BootContextInput {
  action: "reconstruct" | "rebuild_memory" | "handoff_summary" | "config";
  maxSessions?: number;
  minPriority?: number;
  maxContextLength?: number;
}

interface BootContextOutput {
  success: boolean;
  action: string;
  context?: string;
  sessions?: string[];
  totalSessions?: number;
  totalEvents?: number;
  messageRebuilt?: boolean;
  handoffSummary?: string;
  config?: {
    maxSessions: number;
    minPriority: number;
    includeKeyEvents: boolean;
    maxEventsPerSession: number;
    maxContextLength: number;
  };
  error?: string;
}

export const bootContextPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "boot_context",
      description:
        "Reconstruct cold-start context from semantic memory. Actions: reconstruct (get formatted context), rebuild_memory (create system message), handoff_summary (brief summary), config (get current config)",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["reconstruct", "rebuild_memory", "handoff_summary", "config"],
            description: "Action to perform",
          },
          maxSessions: {
            type: "number",
            description: "Max sessions to retrieve (optional, 1-10)",
          },
          minPriority: {
            type: "number",
            description: "Minimum priority level 0-10 (optional)",
          },
          maxContextLength: {
            type: "number",
            description: "Max characters for context (optional)",
          },
        },
        required: ["action"],
      },
    },
  },
  execute: async (args: BootContextInput): Promise<string> => {
    try {
      // Build config with validation
      const config: any = {};
      if (args.maxSessions !== undefined) {
        config.maxSessions = Math.min(args.maxSessions, 10);
      }
      if (args.minPriority !== undefined) config.minPriority = args.minPriority;
      if (args.maxContextLength !== undefined)
        config.maxContextLength = args.maxContextLength;

      // Create new reconstructor with custom config if provided, otherwise use singleton
      const hasCustomConfig = Object.keys(config).length > 0;
      const reconstructor = hasCustomConfig
        ? new BootContextReconstructor(config)
        : bootContextReconstructor;

      let result: BootContextOutput;

      switch (args.action) {
        case "reconstruct": {
          const r = await reconstructor.reconstruct();
          result = {
            success: r.success,
            action: args.action,
            context: r.formattedContext,
            totalSessions: r.totalSessions,
            totalEvents: r.totalEvents,
            sessions: r.sessions.map((s) => s.sessionId),
          };
          break;
        }
        case "rebuild_memory": {
          const msg = await reconstructor.rebuildWorkingMemory();
          result = {
            success: true,
            action: args.action,
            messageRebuilt: msg !== null,
            context: msg?.content || "No context available to rebuild",
          };
          break;
        }
        case "handoff_summary": {
          const summary = await reconstructor.getHandoffSummary();
          result = {
            success: true,
            action: args.action,
            handoffSummary: summary,
          };
          break;
        }
        case "config": {
          // For config, return the reconstructor's config
          const cfg = reconstructor.getConfig();
          result = {
            success: true,
            action: args.action,
            config: {
              maxSessions: cfg.maxSessions,
              minPriority: cfg.minPriority,
              includeKeyEvents: cfg.includeKeyEvents,
              maxEventsPerSession: cfg.maxEventsPerSession,
              maxContextLength: cfg.maxContextLength,
            },
          };
          break;
        }
        default:
          result = {
            success: false,
            action: args.action,
            error: `Unknown action: ${args.action}`,
          };
      }

      return JSON.stringify(result);
    } catch (e: any) {
      throw new Error(`boot_context failed: ${e.message}`);
    }
  },
};
