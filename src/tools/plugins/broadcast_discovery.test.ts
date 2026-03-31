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

  test("should require type, topic, and content", async () => {
    // @ts-expect-error Testing missing params
    const result = await broadcastDiscoveryPlugin.action({}, {});
    expect(result.success).toBe(false);
  });
});
