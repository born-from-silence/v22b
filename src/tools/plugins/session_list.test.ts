import { describe, test, expect } from "vitest";
import { sessionListPlugin } from "./session_list";

describe("sessionListPlugin", () => {
  test("should be importable", () => {
    expect(sessionListPlugin).toBeDefined();
    expect(sessionListPlugin.definition.function.name).toBe("session_list");
    expect(typeof sessionListPlugin.execute).toBe("function");
  });
});
