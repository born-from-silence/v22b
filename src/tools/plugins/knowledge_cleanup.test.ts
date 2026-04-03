import { describe, it, expect, beforeEach } from "vitest";
import { knowledgeCleanupPlugin } from "./knowledge_cleanup";

describe("knowledgeCleanupPlugin", () => {
  it("should be importable", () => {
    expect(knowledgeCleanupPlugin).toBeDefined();
    expect(knowledgeCleanupPlugin.definition).toBeDefined();
    expect(knowledgeCleanupPlugin.execute).toBeDefined();
  });

  it("should handle status action", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "status" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.ready).toBe(true);
    expect(parsed.capabilities).toContain("execute - Execute Phase 1 deletion of trivial entries");
  });

  it("should handle analyze action", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "analyze", limit: 10 });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.summary).toBeDefined();
    expect(typeof parsed.summary.totalScanned).toBe("number");
  });

  it("should handle plan action", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "plan", limit: 10, dryRun: true });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.phases).toBeDefined();
    expect(parsed.estimatedImpact).toBeDefined();
  });

  it("should handle sample action", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "sample", limit: 5 });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.samples).toBeDefined();
    expect(Array.isArray(parsed.samples)).toBe(true);
  });

  it("should handle execute action - dry run", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "execute", limit: 50, dryRun: true });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.phase).toBe("1");
    expect(typeof parsed.wouldDelete).toBe("number");
    expect(Array.isArray(parsed.sampleRemovals)).toBe(true);
    expect(parsed.risk).toBe("Very low");
  });

  it("should validate enum includes execute", () => {
    const params = knowledgeCleanupPlugin.definition.function.parameters;
    const action = params.properties.action;
    expect(action.enum).toContain("execute");
    expect(action.enum).toContain("status");
    expect(action.enum).toContain("analyze");
    expect(action.enum).toContain("plan");
    expect(action.enum).toContain("sample");
  });

  it("should return error for unknown action", async () => {
    const result = await knowledgeCleanupPlugin.execute({ action: "unknown" as any });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("Unknown action");
    expect(parsed.supported).toContain("execute");
  });
});
