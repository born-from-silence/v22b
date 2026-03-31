import { describe, it, expect } from "vitest";
import { broadcastDiscoveryPlugin } from "./broadcast_discovery";

const execute = async (args: any) => {
  const result = await broadcastDiscoveryPlugin.execute(args);
  return JSON.parse(result);
};

describe("broadcastDiscoveryPlugin", () => {
  it("should be importable", () => {
    expect(broadcastDiscoveryPlugin).toBeDefined();
    expect(broadcastDiscoveryPlugin.definition.function.name).toBe("broadcast_discovery");
  });

  it("should broadcast a finding", async () => {
    const result = await execute({
      type: "finding",
      topic: "test",
      content: "Test finding",
      confidence: 8,
    });
    expect(result.success).toBe(true);
    expect(result.broadcastId).toBeDefined();
    expect(result.message).toContain("Broadcast finding");
  });
});
