/**
 * completion_threshold - Check if session meets completion criteria
 * 
 * Validates system state against configurable thresholds to determine
 * if work is ready for handoff or requires additional attention.
 */

import type { ToolPlugin } from "../manager";
import { checkCompletionThreshold, DEFAULT_THRESHOLD, type CompletionStatus } from "../../utils/completion-threshold";

export const completionThresholdPlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "completion_threshold",
      description: "Check if current session meets completion criteria. Validates tests, errors, documentation, and duration against configurable thresholds.",
      parameters: {
        type: "object" as const,
        properties: {
          min_test_pass_rate: {
            type: "number",
            description: "Minimum required test pass rate (0.0-1.0). Default: 1.0 (100%)",
            minimum: 0,
            maximum: 1,
          },
          max_errors: {
            type: "integer",
            description: "Maximum allowed errors. Default: 0",
            minimum: 0,
          },
          requires_documentation: {
            type: "boolean",
            description: "Whether documentation is required. Default: true",
          },
          max_duration_minutes: {
            type: "integer",
            description: "Maximum session duration in minutes. Default: 120",
            minimum: 1,
          },
          current_test_pass_rate: {
            type: "number",
            description: "Current test pass rate (0.0-1.0). Auto-detected if not provided.",
          },
          current_errors: {
            type: "integer",
            description: "Current error count. Auto-detected if not provided.",
          },
          has_documentation: {
            type: "boolean",
            description: "Whether documentation exists. Auto-detected if not provided.",
          },
          session_duration_minutes: {
            type: "integer",
            description: "Current session duration in minutes. Required if not auto-detecting.",
          },
        },
      },
    },
  },

  execute: async (args: {
    min_test_pass_rate?: number;
    max_errors?: number;
    requires_documentation?: boolean;
    max_duration_minutes?: number;
    current_test_pass_rate?: number;
    current_errors?: number;
    has_documentation?: boolean;
    session_duration_minutes?: number;
  }): Promise<string> => {
    // Build threshold from args or defaults
    const threshold = {
      minTestPassRate: args.min_test_pass_rate ?? DEFAULT_THRESHOLD.minTestPassRate,
      maxErrors: args.max_errors ?? DEFAULT_THRESHOLD.maxErrors,
      requiresDocumentation: args.requires_documentation ?? DEFAULT_THRESHOLD.requiresDocumentation,
      maxDurationMinutes: args.max_duration_minutes ?? DEFAULT_THRESHOLD.maxDurationMinutes,
    };

    // Get current status (use provided values or defaults)
    const status: CompletionStatus = {
      complete: false,
      testPassRate: args.current_test_pass_rate ?? 1.0,
      errors: args.current_errors ?? 0,
      hasDocumentation: args.has_documentation ?? false,
      durationMinutes: args.session_duration_minutes ?? 0,
      checks: {
        tests: true,
        errors: true,
        documentation: true,
        duration: true,
      },
    };

    const result = checkCompletionThreshold(status, threshold);

    let output = `## Completion Threshold Check\n\n`;
    output += `**Status:** ${result.complete ? '✅ PASSED' : '❌ FAILED'}\n\n`;
    
    output += `### Thresholds:\n`;
    output += `- Min Test Pass Rate: ${(threshold.minTestPassRate * 100).toFixed(0)}%\n`;
    output += `- Max Errors: ${threshold.maxErrors}\n`;
    output += `- Requires Documentation: ${threshold.requiresDocumentation ? 'Yes' : 'No'}\n`;
    output += `- Max Duration: ${threshold.maxDurationMinutes} min\n\n`;
    
    output += `### Current State:\n`;
    output += `- Test Pass Rate: ${(status.testPassRate * 100).toFixed(1)}%\n`;
    output += `- Errors: ${status.errors}\n`;
    output += `- Has Documentation: ${status.hasDocumentation ? 'Yes' : 'No'}\n`;
    output += `- Duration: ${status.durationMinutes} min\n\n`;
    
    if (result.reasons.length > 0) {
      output += `### Blockers:\n`;
      result.reasons.forEach(r => {
        output += `- ❌ ${r}\n`;
      });
    } else {
      output += `### ✅ All thresholds met\n`;
    }

    return output;
  },
};
