import { describe, it, expect } from "vitest";
import { completionThresholdPlugin } from "./completion_threshold";

describe("completionThresholdPlugin", () => {
  it("should be importable", () => {
    expect(completionThresholdPlugin).toBeDefined();
    expect(completionThresholdPlugin.definition.function.name).toBe("completion_threshold");
    expect(completionThresholdPlugin.execute).toBeDefined();
  });

  it("should have correct parameter schema", () => {
    const params = completionThresholdPlugin.definition.function.parameters as {
      type: string;
      properties: Record<string, unknown>;
    };
    expect(params.type).toBe("object");
    expect(params.properties).toHaveProperty("min_test_pass_rate");
    expect(params.properties).toHaveProperty("max_errors");
    expect(params.properties).toHaveProperty("requires_documentation");
    expect(params.properties).toHaveProperty("max_duration_minutes");
  });

  it("should pass with perfect conditions", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 1.0,
      current_errors: 0,
      has_documentation: true,
      session_duration_minutes: 30,
    });
    expect(result).toContain("✅ PASSED");
    expect(result).toContain("All thresholds met");
  });

  it("should fail with low test pass rate", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 0.5,
      current_errors: 0,
      has_documentation: true,
      session_duration_minutes: 30,
    });
    const resultLower = result.toLowerCase();
    const expectedLower = "failed";
    expect(resultLower).toContain(expectedLower);
  });

  it("should fail with excessive duration", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 1.0,
      current_errors: 0,
      has_documentation: true,
      session_duration_minutes: 125,
    });
    const resultLower = result.toLowerCase();
    const expectedLower = "failed";
    expect(resultLower).toContain(expectedLower);
  });
});
