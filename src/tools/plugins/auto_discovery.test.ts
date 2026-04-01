import { describe, it, expect, vi, beforeEach } from "vitest";

describe("autoDiscoveryPlugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should be importable", async () => {
    const { autoDiscoveryPlugin } = await import("./auto_discovery");
    expect(autoDiscoveryPlugin).toBeDefined();
    expect(autoDiscoveryPlugin.definition).toBeDefined();
  });
});
