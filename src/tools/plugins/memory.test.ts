import { describe, it, expect } from "vitest";
import type { memoryPlugin as MemoryPluginType } from "./memory";

describe("memoryPlugin structure", () => {
  it("should be importable", async () => {
    // Dynamic import to avoid hoisting issues
    const { memoryPlugin, memoryQueryPlugin, memoryStatsPlugin } = await import("./memory");
    
    expect(memoryPlugin).toBeDefined();
    expect(memoryPlugin.definition).toBeDefined();
    expect(memoryPlugin.definition.function.name).toBe("memory_store");
    expect(memoryPlugin.execute).toBeDefined();
    
    expect(memoryQueryPlugin).toBeDefined();
    expect(memoryQueryPlugin.definition.function.name).toBe("memory_query");
    
    expect(memoryStatsPlugin).toBeDefined();
    expect(memoryStatsPlugin.definition.function.name).toBe("memory_stats");
  });
});
