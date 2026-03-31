import { describe, it, expect } from "vitest";
import { knowledgeSynthesizePlugin, knowledgeSynthesizeSchema } from "./knowledge_synthesize";

const TEST_TIMEOUT = 15000;

describe("Knowledge Synthesize Plugin", () => {
  describe("Schema", () => {
    it("has correct name", () => {
      expect(knowledgeSynthesizeSchema.name).toBe("knowledge_synthesize");
    });

    it("has required parameters", () => {
      expect(knowledgeSynthesizeSchema.parameters).toBeDefined();
      expect(knowledgeSynthesizeSchema.parameters.properties).toBeDefined();
    });
  });

  describe("Plugin", () => {
    it("exists with correct name", () => {
      expect(knowledgeSynthesizePlugin.definition.function.name).toBe("knowledge_synthesize");
    });

    it("has execute function", () => {
      expect(knowledgeSynthesizePlugin.execute).toBeDefined();
    });

    it("can synthesize daily snapshot", async () => {
      const result = await knowledgeSynthesizePlugin.execute({
        timeframe: "day",
        minImportance: 8,
      });
      expect(typeof result).toBe("string");
      expect(result).toContain("Project Summary");
    }, TEST_TIMEOUT);

    it("can synthesize weekly snapshot", async () => {
      const result = await knowledgeSynthesizePlugin.execute({
        timeframe: "week",
        minImportance: 7,
      });
      expect(typeof result).toBe("string");
      expect(result).toContain("Coverage:");
    }, TEST_TIMEOUT);
  });
});
