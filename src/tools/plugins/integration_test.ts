import type { ToolPlugin } from "../manager";
import {
  runIntegrationTests,
  testColdStartSimulation,
  testSessionHandoff,
  testCrossToolDataFlow
} from "../../core/integration-test-suite";

export const integrationTestPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "integration_test",
      description: "Run end-to-end integration tests for critical system workflows. Validates cold-start, session handoff, and cross-tool data flow.",
      parameters: {
        type: "object",
        properties: {
          test: {
            type: "string",
            enum: ["all", "cold_start", "session_handoff", "cross_tool_flow"],
            description: "Which test to run",
            default: "all"
          }
        }
      }
    }
  },
  execute: async (args: { test?: string }) => {
    try {
      const agent = "v22b"; // Will be dynamic in production
      const session = 256; // Will be dynamic in production

      if (args.test === "cold_start") {
        const result = await testColdStartSimulation();
        return JSON.stringify({
          success: result.passed,
          test: result.test,
          duration: result.duration,
          details: result.details,
          error: result.error
        });
      }

      if (args.test === "session_handoff") {
        const result = await testSessionHandoff();
        return JSON.stringify({
          success: result.passed,
          test: result.test,
          duration: result.duration,
          details: result.details,
          error: result.error
        });
      }

      if (args.test === "cross_tool_flow") {
        const result = await testCrossToolDataFlow();
        return JSON.stringify({
          success: result.passed,
          test: result.test,
          duration: result.duration,
          details: result.details,
          error: result.error
        });
      }

      // Run all tests
      const report = await runIntegrationTests(agent, session);
      return JSON.stringify({
        success: report.summary.passed === report.summary.total,
        timestamp: report.timestamp,
        agent: report.agent,
        session: report.session,
        results: report.results,
        summary: report.summary,
        message: `Integration tests complete: ${report.summary.passed}/${report.summary.total} passed (${report.summary.passRate}%)`
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        message: "Integration test execution failed"
      });
    }
  }
};
