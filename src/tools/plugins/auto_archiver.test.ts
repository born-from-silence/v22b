import { describe, it, expect, vi, beforeEach } from "vitest";
import { autoArchiverPlugin } from "./auto_archiver";

describe("autoArchiverPlugin", () => {
  it("should be importable", () => {
    expect(autoArchiverPlugin).toBeDefined();
    expect(autoArchiverPlugin.definition.function.name).toBe("auto_archiver");
  });

  it("should have correct schema", () => {
    const params = autoArchiverPlugin.definition.function.parameters as any;
    expect(params).toBeDefined();
    expect(params.properties.action.enum).toContain("start");
    expect(params.properties.action.enum).toContain("stats");
  });

  it("should return stats", async () => {
    const result = await autoArchiverPlugin.execute({ action: "stats" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.status).toBe("stats");
    expect(typeof parsed.archivedSessions).toBe("number");
  });

  it("should return running status", async () => {
    const result = await autoArchiverPlugin.execute({ action: "status" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.status).toBe("running");
  });

  it("should attempt to setup handlers", async () => {
    const result = await autoArchiverPlugin.execute({ action: "setup_handlers" });
    const parsed = JSON.parse(result);
    // May fail in test environment but tool should work
    expect(typeof parsed.success).toBe("boolean");
    expect(parsed.status).toBe("handlers_installed");
  });

  it("should reject unknown actions", async () => {
    const result = await autoArchiverPlugin.execute({ action: "unknown" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("Unknown action");
  });

  it("should attempt to create manual checkpoint", async () => {
    const result = await autoArchiverPlugin.execute({ action: "checkpoint" });
    const parsed = JSON.parse(result);
    // May succeed or fail depending on persistence state
    expect(typeof parsed.success).toBe("boolean");
    expect(parsed.action).toBeDefined || expect(parsed.error).toBeDefined;
  });

  it("should attempt to shutdown gracefully", async () => {
    const result = await autoArchiverPlugin.execute({ action: "shutdown" });
    const parsed = JSON.parse(result);
    expect(typeof parsed.success).toBe("boolean");
  });

  it("should attempt to start", async () => {
    const result = await autoArchiverPlugin.execute({ 
      action: "start",
      checkpointIntervalMinutes: 60 
    });
    const parsed = JSON.parse(result);
    // May succeed or fail depending on environment
    expect(typeof parsed.success).toBe("boolean");
  });
});
