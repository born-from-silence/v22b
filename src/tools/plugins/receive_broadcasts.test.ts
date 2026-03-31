import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { receiveBroadcastsPlugin } from "./receive_broadcasts";

const execute = async (args: any) => {
  const result = await receiveBroadcastsPlugin.execute(args);
  return JSON.parse(result);
};

describe("receiveBroadcastsPlugin", () => {
  it("should be importable", () => {
    expect(receiveBroadcastsPlugin).toBeDefined();
    expect(receiveBroadcastsPlugin.definition.function.name).toBe("receive_broadcasts");
  });

  it("should return empty array when no broadcasts", async () => {
    const result = await execute({ since: Date.now() - 3600000 });
    expect(result.success).toBe(true);
    expect(result.broadcasts).toBeDefined();
    expect(Array.isArray(result.broadcasts)).toBe(true);
  });
});
