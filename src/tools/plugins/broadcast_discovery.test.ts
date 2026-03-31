import { describe, test, expect } from "vitest";
import { broadcastDiscoveryPlugin } from "./broadcast_discovery";

describe("broadcastDiscoveryPlugin", () => {
  test("should be importable", () => {
    expect(broadcastDiscoveryPlugin).toBeDefined();
  });

  test("should broadcast a finding", async () => {
    const result = await broadcastDiscoveryPlugin.action({
      type: "finding",
      topic: "semantic-memory",
      content: "Test finding about semantic memory",
      confidence: 8,
    }, {});

    expect(result.success).toBe(true);
    expect(result.broadcastId).toBeDefined();
    expect(result.message).toContain("Broadcast");
  });

  test("should handle missing confidence", async () => {
    const result = await broadcastDiscoveryPlugin.action({
      type: "claim",
      topic: "test",
      content: "Test claim",
    }, {});
    expect(result.success).toBe(true);
    expect(result.broadcastId).toBeDefined();
  });
});
