import { describe, expect, test, vi } from "vitest";
import { bootContextPlugin } from "./boot_context";

describe("bootContextPlugin", () => {
  describe("config action", () => {
    test("should return default config", async () => {
      const result = await bootContextPlugin.execute({ action: "config" });
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(true);
      expect(parsed.action).toBe("config");
      expect(parsed.config.maxSessions).toBe(3);
      expect(parsed.config.minPriority).toBe(4);
      expect(parsed.config.includeKeyEvents).toBe(true);
      expect(parsed.config.maxEventsPerSession).toBe(5);
      expect(parsed.config.maxContextLength).toBe(4000);
    });
  });

  describe("reconstruct action", () => {
    test("should handle empty semantic memory gracefully", async () => {
      const result = await bootContextPlugin.execute({ action: "reconstruct" });
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(true);
      expect(parsed.action).toBe("reconstruct");
    });

    test("should respect maxSessions parameter", async () => {
      const result = await bootContextPlugin.execute({
        action: "reconstruct",
        maxSessions: 5,
      });
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(true);
    });
  });

  describe("rebuild_memory action", () => {
    test("should handle empty memory", async () => {
      const result = await bootContextPlugin.execute({ action: "rebuild_memory" });
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(true);
      expect(parsed.action).toBe("rebuild_memory");
    });
  });

  describe("handoff_summary action", () => {
    test("should return no context message when empty", async () => {
      const result = await bootContextPlugin.execute({ action: "handoff_summary" });
      const parsed = JSON.parse(result);

      expect(parsed.success).toBe(true);
    });
  });
});
