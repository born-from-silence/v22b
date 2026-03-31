import { describe, test, expect } from "vitest";
import { sessionArchivePlugin } from "./session_archive";

describe("SessionArchivePlugin", () => {
  test("should be importable", () => {
    expect(sessionArchivePlugin).toBeDefined();
    expect(sessionArchivePlugin.definition.function.name).toBe("session_archive");
    expect(typeof sessionArchivePlugin.execute).toBe("function");
  });
});
