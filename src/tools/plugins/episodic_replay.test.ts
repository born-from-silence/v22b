import { describe, it, expect } from "vitest";
import { episodicReplayPlugin } from "./episodic_replay";

describe("EpisodicReplayPlugin", () => {
  it("should be importable", () => {
    expect(episodicReplayPlugin).toBeDefined();
    expect(episodicReplayPlugin.definition.function.name).toBe("episodic_replay");
  });

  it("should have correct definition", () => {
    expect(episodicReplayPlugin.definition).toBeDefined();
    expect(episodicReplayPlugin.definition.type).toBe("function");
    expect(episodicReplayPlugin.execute).toBeDefined();
  });

  it("should support analyze mode", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "analyze"
    });
    
    expect(result).toBeDefined();
    const parsed = JSON.parse(result);
    // Should return session statistics or error if no sessions
    if (parsed.success) {
      expect(parsed.totalSessions).toBeGreaterThanOrEqual(0);
      expect(parsed.byAgent).toBeDefined();
      expect(parsed.bySize).toBeDefined();
    }
  });

  it("should require sessionId for extract mode", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "extract"
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("sessionId required");
  });

  it("should require sessionId for replay mode", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "replay"
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("sessionId required");
  });

  it("should support suggest mode with query", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "suggest",
      query: "fix memory",
      maxPatterns: 3
    });
    
    expect(result).toBeDefined();
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
  });

  it("should handle suggest mode without query", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "suggest"
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.message).toContain("No query provided");
  });

  it("should handle unknown mode gracefully", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "unknown_made_up_mode" as any
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("Unknown mode");
  });

  it("should handle extract for non-existent session", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "extract",
      sessionId: "non-existent-session-12345"
    });
    
    const parsed = JSON.parse(result);
    // Should return error for missing session
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("not found");
  });

  it("should handle replay for non-existent session", async () => {
    const result = await episodicReplayPlugin.execute({
      mode: "replay",
      sessionId: "non-existent-session-12345"
    });
    
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain("not found");
  });
});
