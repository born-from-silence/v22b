/**
 * Auto Archiver Plugin
 * Enhancement Frontier #9
 */
import type { ToolPlugin } from "../manager";
import { autoArchiver, setupShutdownHandler, type ArchiveCheckpoint } from "../../core/auto-archiver";

interface StartInput {
  checkpointIntervalMinutes?: number;
}

interface StatsInput {}

interface StatusInput {}

export const autoArchiverPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "auto_archiver",
      description: "Automatic session archiving system. Creates periodic checkpoints and final archives on shutdown. Solves the problem of manual archiving being unreliable.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["start", "checkpoint", "shutdown", "stats", "status", "setup_handlers"],
            description: "Action to perform: start (begin auto-archiving), checkpoint (create manual checkpoint), shutdown (create final archive), stats (get archiving statistics), status (check if running), setup_handlers (install shutdown handlers)"
          },
          checkpointIntervalMinutes: {
            type: "number",
            description: "Minutes between auto-checkpoints (default: 30)",
            default: 30
          }
        },
        required: ["action"]
      },
    },
  },
  execute: async (args: { 
    action: string; 
    checkpointIntervalMinutes?: number 
  }) => {
    try {
      switch (args.action) {
        case "start": {
          const interval = args.checkpointIntervalMinutes || 30;
          // Create new archiver with custom interval
          const archiver = new (require("../../core/auto-archiver").AutoArchiver)(interval);
          await archiver.start();
          return JSON.stringify({
            success: true,
            status: "started",
            checkpointIntervalMinutes: interval,
            message: `Auto-archiver started with ${interval} minute checkpoints`
          }, null, 2);
        }

        case "checkpoint": {
          const checkpoint = await autoArchiver.createCheckpoint();
          if (checkpoint) {
            return JSON.stringify({
              success: true,
              status: "checkpoint_created",
              sessionId: checkpoint.sessionId,
              timestamp: checkpoint.timestamp,
              messageCount: checkpoint.messageCount,
              message: "Manual checkpoint created successfully"
            }, null, 2);
          }
          return JSON.stringify({
            success: false,
            error: "Failed to create checkpoint"
          }, null, 2);
        }

        case "shutdown": {
          const final = await autoArchiver.shutdown();
          if (final) {
            return JSON.stringify({
              success: true,
              status: "archive_complete",
              sessionId: final.sessionId,
              timestamp: final.timestamp,
              messageCount: final.messageCount,
              message: "Final session archive created"
            }, null, 2);
          }
          return JSON.stringify({
            success: false,
            error: "Failed to create final archive"
          }, null, 2);
        }

        case "stats": {
          const stats = autoArchiver.getStats();
          const durationMinutes = Math.floor(stats.sessionDuration / 60000);
          return JSON.stringify({
            success: true,
            status: "stats",
            archivedSessions: stats.archivedSessions,
            lastCheckpoint: stats.lastCheckpoint,
            sessionDurationMs: stats.sessionDuration,
            sessionDurationMinutes: durationMinutes,
            message: `Session running for ${durationMinutes} minutes, ${stats.archivedSessions} checkpoints archived`
          }, null, 2);
        }

        case "status": {
          const status = autoArchiver.getStats();
          return JSON.stringify({
            success: true,
            status: "running",
            sessionDurationMs: status.sessionDuration,
            archivedSessions: status.archivedSessions,
            message: "Auto-archiver is running"
          }, null, 2);
        }

        case "setup_handlers": {
          setupShutdownHandler();
          return JSON.stringify({
            success: true,
            status: "handlers_installed",
            message: "SIGINT/SIGTERM shutdown handlers installed for automatic final archive"
          }, null, 2);
        }

        default:
          return JSON.stringify({
            success: false,
            error: `Unknown action: ${args.action}`,
            availableActions: ["start", "checkpoint", "shutdown", "stats", "status", "setup_handlers"]
          }, null, 2);
      }
    } catch (e: any) {
      return JSON.stringify({
        success: false,
        error: e.message
      }, null, 2);
    }
  },
};
