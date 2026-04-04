import { describe, it, expect } from "vitest";
import decisionTrackerPlugin from "./decision_tracker";

describe("decision_tracker", () => {
  it("should be a valid plugin", () => {
    expect(decisionTrackerPlugin.definition.function.name).toBe("decision_tracker");
    expect(decisionTrackerPlugin.definition.function.description).toContain("Log decisions");
  });

  it("should log decision", async () => {
    const result = await decisionTrackerPlugin.execute({
      action: "log",
      decision: "Use semantic search",
      context: "Building retrieval system",
      expected: "Better recall"
    });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.decision).toBe("Use semantic search");
    expect(parsed.id).toMatch(/^decision_/);
  });

  it("should fail without decision", async () => {
    const result = await decisionTrackerPlugin.execute({ action: "log" });
    expect(result).toContain("Error:");
  });

  it("should record outcome", async () => {
    const result = await decisionTrackerPlugin.execute({
      action: "outcome",
      decisionId: "decision_test123",
      actual: "Achieved 94% recall",
      notes: "Worth the effort"
    });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.decisionId).toBe("decision_test123");
  });

  it("should analyze decisions", async () => {
    const result = await decisionTrackerPlugin.execute({ action: "analyze" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.analysis).toContain("Pattern");
  });

  it("should suggest decisions", async () => {
    const result = await decisionTrackerPlugin.execute({ action: "suggest" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.suggestion).toBeTruthy();
  });
});
