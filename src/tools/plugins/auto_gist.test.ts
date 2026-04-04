import { describe, it, expect } from "vitest";
import { autoGistPlugin } from "./auto_gist";

describe("autoGistPlugin", () => {
  it("should be defined with correct name", () => {
    expect(autoGistPlugin).toBeDefined();
    expect(autoGistPlugin.definition.function.name).toBe("auto_gist");
  });

  it("should have proper schema", () => {
    const params = autoGistPlugin.definition.function.parameters as any;
    expect(params.type).toBe("object");
    expect(params.properties.startSession).toBeDefined();
    expect(params.properties.endSession).toBeDefined();
    expect(params.properties.topic).toBeDefined();
    expect(params.properties.minImportance).toBeDefined();
  });

  it("should execute and return valid structure", async () => {
    const result = await autoGistPlugin.execute({ 
      minImportance: 9,
      maxSessions: 5,
      storeResult: false
    });
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("success");
    expect(typeof parsed.success).toBe("boolean");
  });
});
