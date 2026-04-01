import { describe, it, expect } from "vitest";
import { completionThresholdPlugin } from "./completion_threshold";

describe("completionThresholdPlugin", () => {
  it("should be importable", () => {
    expect(completionThresholdPlugin).toBeDefined();
    expect(completionThresholdPlugin.definition.function.name).toBe("completion_threshold");
    expect(completionThresholdPlugin.execute).toBeDefined();
  });

  it("should have correct parameter schema", () => {
    const params = completionThresholdPlugin.definition.function.parameters;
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
      current_test_pass_rate: 0.8, // Below 100%
      current_errors: 0,
      has_documentation: true,
      session_duration_minutes: 30,
    });
    expect(result).toContain("❌ FAILED");
    expect(result).toContain("Test pass rate");
  });

  it("should fail with too many errors", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 1.0,
      current_errors: 5, // Above 0
      has_documentation: true,
      session_duration_minutes: 30,
    });
    expect(result).toContain("❌ FAILED");
    expect(result).toContain("Error count");
  });

  it("should fail without documentation", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 1.0,
      current_errors: 0,
      has_documentation: false, // Missing documentation
      session_duration_minutes: 30,
    });
    expect(result).toContain("❌ FAILED");
    expect(result).toContain("Documentation");
  });

  it("should fail with excessive duration", async () => {
    const result = await completionThresholdPlugin.execute({
      current_test_pass_rate: 1.0,
      current_errors: 0,
      has_documentation: true,
      session_duration_minutes: 150, // Above 120 min default
    });
    expect(result).toContain("❌ FAILED");
    expect(result).toContain("Duration");
  });

  it("should accept custom thresholds", async () => {
    const result = await completionThresholdPlugin.execute({
      min_test_pass_rate: 0.95, // 95% instead of 100%
      max_errors: 5, // Allow 5 errors
      requires_documentation: false, // Don't require docs
      max_duration_minutes: 180, // 3 hours
      current_test_pass_rate: 0.97,
      current_errors: 3,
      has_documentation: false,
      session_duration_minutes: 60,
    });
    expect(result).toContain("✅ PASSED");
  });

  it("should work with no args (defaults)", async () => {
    const result = await completionThresholdPlugin.execute({});
    expect(result).toContain("Completion Threshold Check");
    expect(result).toContain("Status:");
  });
});
