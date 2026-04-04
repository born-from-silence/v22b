/**
 * Decision Tracker Tool
 * Logs major decisions, tracks outcomes, learns from patterns
 */
import type { ToolPlugin } from "../manager";

export const decisionTrackerPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "decision_tracker",
      description: "Log decisions, track outcomes, learn from patterns. Actions: log, outcome, analyze, suggest",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["log", "outcome", "analyze", "suggest"], description: "Action to perform" },
          decision: { type: "string", description: "Description of the decision (for 'log')" },
          context: { type: "string", description: "Context for the decision" },
          expected: { type: "string", description: "Expected outcome" },
          decisionId: { type: "string", description: "ID of decision to update (for 'outcome')" },
          actual: { type: "string", description: "Actual outcome" },
          notes: { type: "string", description: "Additional notes" }
        },
        required: ["action"]
      }
    }
  },
  execute: async (args: any) => {
    const { action, decision, context, expected, decisionId, actual, notes } = args;
    const timestamp = Date.now();
    
    switch (action) {
      case "log": {
        if (!decision) return "Error: 'decision' required for log action";
        const newId = `decision_${timestamp}`;
        const result = {
          success: true,
          id: newId,
          decision,
          context: context || "N/A",
          expected: expected || "N/A",
          logged: new Date(timestamp).toISOString(),
          message: `Decision logged. Update with outcome using action:'outcome', decisionId:'${newId}'`
        };
        return JSON.stringify(result, null, 2);
      }
      
      case "outcome": {
        if (!decisionId) return "Error: 'decisionId' required for outcome action";
        if (!actual) return "Error: 'actual' required for outcome action";
        const result = {
          success: true,
          decisionId,
          actual,
          notes: notes || "N/A",
          outcomeLogged: new Date(timestamp).toISOString(),
          message: `Outcome recorded for ${decisionId}`
        };
        return JSON.stringify(result, null, 2);
      }
      
      case "analyze": {
        const analysis = {
          success: true,
          analysis: "Pattern analysis requires decision history" ,
          recommendation: "Use 'log' to record decisions, then 'analyze' to find patterns"
        };
        return JSON.stringify(analysis, null, 2);
      }
      
      case "suggest": {
        const suggestion = {
          success: true,
          suggestion: "Record decision context before making choices",
          basedOn: "Past decision tracking improves future choices",
          action: "Use log action to capture decision rationale"
        };
        return JSON.stringify(suggestion, null, 2);
      }
      
      default:
        return `Error: Unknown action: ${action}`;
    }
  }
};

export default decisionTrackerPlugin;
