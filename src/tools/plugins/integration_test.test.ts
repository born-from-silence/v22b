import { describe, it, expect } from "vitest";
import { integrationTestPlugin } from "./integration_test";

describe("integrationTestPlugin", () => {
  it("should be importable and have correct structure", () => {
    expect(integrationTestPlugin).toBeDefined();
    expect(integrationTestPlugin.definition).toBeDefined();
    expect(integrationTestPlugin.definition.function).toBeDefined();
    expect(integrationTestPlugin.definition.function.name).toBe("integration_test");
    expect(integrationTestPlugin.execute).toBeDefined();
  });

  it("should have correct parameter schema", () => {
    const params = integrationTestPlugin.definition.function.parameters as any;
    expect(params).toBeDefined();
    expect(params.type).toBe("object");
    expect(params.properties).toBeDefined();
    expect(params.properties.test).toBeDefined();
    expect(params.properties.test.type).toBe("string");
    expect(params.properties.test.enum).toContain("all");
    expect(params.properties.test.enum).toContain("cold_start");
  });

  it("should run all tests with no args", async () => {
    const result = await integrationTestPlugin.execute({});
    const parsed = JSON.parse(result);
    expect(parsed.success).toBeDefined();
    expect(parsed.results).toBeDefined();
    expect(parsed.summary).toBeDefined();
    expect(parsed.results.length).toBe(3); // 3 workflow tests
  });

  it("should run cold_start test specifically", async () => {
    const result = await integrationTestPlugin.execute({ test: "cold_start" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.test).toBe("Cold Start Simulation");
    expect(parsed.duration).toBeDefined();
  });

  it("should run session_handoff test specifically", async () => {
    const result = await integrationTestPlugin.execute({ test: "session_handoff" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.test).toBe("Session Handoff Workflow");
  });

  it("should run cross_tool_flow test specifically", async () => {
    const result = await integrationTestPlugin.execute({ test: "cross_tool_flow" });
    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.test).toBe("Cross-Tool Data Flow");
  });

  it("should report timing information", async () => {
    const result = await integrationTestPlugin.execute({ test: "cold_start" });
    const parsed = JSON.parse(result);
    expect(parsed.duration).toBeGreaterThanOrEqual(0);
    expect(typeof parsed.duration).toBe("number");
  });
});
