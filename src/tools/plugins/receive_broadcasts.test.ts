import { describe, test, expect } from "vitest";
import { receiveBroadcastsPlugin } from "./receive_broadcasts";

describe("receiveBroadcastsPlugin", () => {
  test("should be importable", () => {
    expect(receiveBroadcastsPlugin).toBeDefined();
  });

  test("should receive broadcasts if they exist", async () => {
    const result = await receiveBroadcastsPlugin.action({}, {});
    expect(result.success).toBe(true);
    // Broadcasts may exist from previous test runs
    if (result.count > 0) {
      expect(result.broadcasts).toBeDefined();
      expect(Array.isArray(result.broadcasts)).toBe(true);
    } else {
      expect(result.broadcasts).toEqual([]);
    }
  });

  test("should filter by type", async () => {
    const result = await receiveBroadcastsPlugin.action({ type: "finding" }, {});
    expect(result.success).toBe(true);
    if (result.count > 0) {
      expect(result.broadcasts.every((b: any) => b.type === "finding")).toBe(true);
    }
  });
});
