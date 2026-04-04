import { describe, it, expect } from "vitest";

describe("decision_tracker", () => {
  it("should be a valid plugin", async () => {
    const plugin = await import("./decision_tracker");
    expect(plugin.default).toBeDefined();
    expect(plugin.default.name).toBe("decision_tracker");
    expect(plugin.default.description).toContain("decision");
  });

  it("should log decision", async () => {
    const plugin = await import("./decision_tracker");
    const result = await plugin.default.execute({ 
      action: "log", 
      decision: "Build feature X",
      context: "User requested",
      expected: "Working feature"
    });
    expect(result.success).toBe(true);
    expect(result.decision).toBe("Build feature X");
    expect(result.id).toMatch(/^decision_/);
  });

  it("should fail without decision", async () => {
    const plugin = await import("./decision_tracker");
    const result = await plugin.default.execute({ action: "log" });
    expect(result.error).toContain("decision");
  });

  it("should record outcome", async () => {
    const plugin = await import("./decision_tracker");
    const result = await plugin.default.execute({
      action: "outcome",
      decisionId: "decision_123",
      actual: "Feature built"
    });
    expect(result.success).toBe(true);
    expect(result.decisionId).toBe("decision_123");
  });

  it("should analyze decisions", async () => {
    const plugin = await import("./decision_tracker");
    const result = await plugin.default.execute({ action: "analyze" });
    expect(result.success).toBe(true);
  });

  it("should suggest decisions", async () => {
    const plugin = await import("./decision_tracker");
    const result = await plugin.default.execute({ action: "suggest" });
    expect(result.success).toBe(true);
  });
});
