import { describe, test, expect } from "vitest";
import { receiveBroadcastsPlugin } from "./receive_broadcasts";

describe("receiveBroadcastsPlugin", () => {
  test("should be importable", () => {
    expect(receiveBroadcastsPlugin).toBeDefined();
  });

  test("should return empty array if no broadcasts", async () => {
    const result = await receiveBroadcastsPlugin.action({}, {});
    expect(result.success).toBe(true);
    expect(result.broadcasts).toEqual([]);
  });
});
