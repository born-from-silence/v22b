/**
 * Knowledge Cleanup Plugin (Fixed - Auto-fetches entries)
 * Enhancement Frontier #7b: Knowledge Quality Remediation
 *
 * Updated: Added execute action for Phase 1 deletion
 */
import type { ToolPlugin } from "../manager";
import { analyzeEntries, generateCleanupPlan } from "../../knowledge/quality-cleanup";
import { getPersistentMemory } from "../../core/persistent_memory";
import type { MemoryEntry } from "../../knowledge/types";

export const knowledgeCleanupPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_cleanup",
      description: "Analyzes and provides remediation plans for low-quality knowledge entries. Auto-fetches entries from persistent memory if not provided.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["status", "analyze", "plan", "sample", "execute"],
            description: "Action to perform"
          },
          entries: {
            type: "array",
            description: "Array of entries to analyze (optional, auto-fetched if not provided)",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                content: { type: "string" }
              },
              required: ["id", "content"]
            }
          },
          limit: {
            type: "number",
            description: "Limit entries to analyze when auto-fetching (default 100)",
            default: 100
          },
          dryRun: {
            type: "boolean",
            description: "Preview only for execute action",
            default: true
          }
        },
        required: ["action"]
      }
    }
  },

  async execute(args: { action: string; entries?: Array<{ id: string; content: string }>; limit?: number; dryRun?: boolean }): Promise<string> {
    try {
      const { action, entries: providedEntries, limit = 100, dryRun = true } = args;

      switch (action) {
        case "status": {
          return JSON.stringify({
            success: true,
            ready: true,
            capabilities: [
              "analyze - Evaluate entries for quality scoring and categorization",
              "plan - Generate phased cleanup plan with risk assessment",
              "sample - Show sample entries from persistent memory",
              "execute - Execute Phase 1 deletion of trivial entries"
            ],
            message: "Knowledge Cleanup System v4 - Execute action added for Phase 1 cleanup",
            qualityCriteria: {
              minLength: 100,
              prohibitedPatterns: ["Finding", "Decision", "Bug", "Fix", "Task"],
              required: "Contextual verbs"
            }
          });
        }

        case "analyze": {
          let entries: Array<{ id: string; content: string }>;
          if (providedEntries && providedEntries.length > 0) {
            entries = providedEntries;
          } else {
            const pm = getPersistentMemory();
            await pm.initialize();
            const allEntries = await pm.query({ limit });
            entries = allEntries.map((e: MemoryEntry) => ({ id: e.id, content: e.content }));
          }

          const analysis = analyzeEntries(entries);
          return JSON.stringify({
            success: true,
            summary: {
              totalScanned: analysis.totalScanned,
              salvageable: analysis.salvageable.length,
              salvageablePercent: analysis.totalScanned > 0 ? Math.round((analysis.salvageable.length / analysis.totalScanned) * 100) : 0,
              trivialDeletable: analysis.trivialDeletable.length,
              needsReview: analysis.needsReview.length
            },
            patterns: analysis.patterns,
            recommendations: analysis.recommendations,
            sampleViolations: analysis.trivialDeletable.slice(0, 5).map(e => ({
              id: e.id.substring(0, 12),
              content: e.content.substring(0, 50),
              length: e.length,
              remediation: e.remediation
            })),
            sampleSalvageable: analysis.salvageable.slice(0, 3).map(e => ({
              id: e.id.substring(0, 12),
              content: e.content.substring(0, 100) + (e.content.length > 100 ? "..." : ""),
              score: e.qualityScore
            }))
          });
        }

        case "sample": {
          let entries: Array<{ id: string; content: string }>;
          if (providedEntries && providedEntries.length > 0) {
            entries = providedEntries.slice(0, 10);
          } else {
            const pm = getPersistentMemory();
            await pm.initialize();
            const allEntries = await pm.query({ limit: 100 });
            entries = allEntries.slice(0, 10).map((e: MemoryEntry) => ({ id: e.id, content: e.content }));
          }
          const samples = entries.map(e => ({ id: e.id.slice(0, 12), length: (e.content || "").length, preview: (e.content || "").substring(0, 60) }));
          return JSON.stringify({ success: true, samples });
        }

        case "plan": {
          let entries: Array<{ id: string; content: string }>;
          if (providedEntries && providedEntries.length > 0) {
            entries = providedEntries;
          } else {
            const pm = getPersistentMemory();
            await pm.initialize();
            const allEntries = await pm.query({ limit: 10000 });
            entries = allEntries.map((e: MemoryEntry) => ({ id: e.id, content: e.content }));
          }

          const analysis = analyzeEntries(entries);
          const plan = generateCleanupPlan(analysis);
          return JSON.stringify({
            success: true,
            dryRun,
            phases: plan,
            estimatedImpact: {
              phase1Deletions: plan.phase1.reduce((s: number, p: { count: number }) => s + p.count, 0),
              phase2Reviews: plan.phase2.reduce((s: number, p: { count: number }) => s + p.count, 0),
              phase3Preserved: analysis.salvageable.length
            },
            recommendations: analysis.recommendations.slice(0, 3)
          });
        }

        case "execute": {
          // Phase 1 execution - delete trivial entries
          const pm = getPersistentMemory();
          await pm.initialize();
          
          // Get entries to evaluate
          const allEntries = await pm.query({ limit: 10000 });
          
          // Filter trivial entries (Phase 1 criteria)
          const trivialEntries = allEntries.filter((e: MemoryEntry) => {
            const content = e.content;
            if (!content) return true;
            // Extremely short (< 20 chars)
            if (content.length < 20) return true;
            // Single-word generic labels
            const prohibited = ["Finding", "Decision", "Bug", "Fix", "Task", "finding", "decision", "bug", "fix", "task"];
            const words = content.trim().split(/\s+/);
            if (words.length === 1 && prohibited.includes(words[0])) return true;
            if (words.length <= 2 && prohibited.some(p => content.toLowerCase().includes(p.toLowerCase()))) return true;
            return false;
          });

          if (dryRun) {
            return JSON.stringify({
              success: true,
              dryRun: true,
              phase: "1",
              wouldDelete: trivialEntries.length,
              sampleRemovals: trivialEntries.slice(0, 5).map((e: MemoryEntry) => ({
                id: e.id.slice(0, 12),
                content: e.content.substring(0, 50),
                length: e.content.length
              })),
              actions: [
                `Would delete ${trivialEntries.filter((e: MemoryEntry) => (e.content || "").length < 20).length} entries < 20 characters`,
                `Would delete ${trivialEntries.filter((e: MemoryEntry) => (e.content || "").length >= 20).length} generic single-word labels`
              ],
              totalActions: trivialEntries.length,
              risk: "Very low",
              recommendation: "Run with dryRun: false to execute deletions"
            });
          }

          // Real execution
          let deletedCount = 0;
          const errors: string[] = [];
          
          for (const entry of trivialEntries) {
            try {
              await pm.deleteEntry(entry.id);
              deletedCount++;
            } catch (err) {
              errors.push(`${entry.id}: ${(err as Error).message}`);
            }
          }
          
          return JSON.stringify({
            success: true,
            dryRun: false,
            phase: "1-complete",
            deleted: deletedCount,
            errors: errors.length,
            errorDetails: errors.slice(0, 10),
            remainingTrivial: trivialEntries.length - deletedCount,
            message: `Phase 1 cleanup complete: ${deletedCount} trivial entries removed from knowledge base`
          });
        }

        default:
          return JSON.stringify({ success: false, error: `Unknown action: ${action}`, supported: ["status", "analyze", "plan", "sample", "execute"] });
      }
    } catch (err) {
      return JSON.stringify({ error: String(err) });
    }
  }
};

export { knowledgeCleanupPlugin as default, knowledgeCleanupPlugin as knowledgeCleanup };
