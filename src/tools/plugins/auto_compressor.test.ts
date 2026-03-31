import { describe, it, expect, vi, beforeEach } from "vitest";
import { autoCompressorPlugin } from "./auto_compressor";
import { resetAutoCompressor } from "../../core/auto_compressor";

describe("autoCompressorPlugin", () => {
  beforeEach(() => {
    resetAutoCompressor();
  });

  it("should be defined with correct structure", () => {
    expect(autoCompressorPlugin).toBeDefined();
    expect(autoCompressorPlugin.definition.function.name).toBe("auto_compressor");
    expect(autoCompressorPlugin.execute).toBeDefined();
  });

  it("should return config", async () => {
    const result = await autoCompressorPlugin.execute({ action: "config" });
    expect(result).toContain("Token threshold");
    expect(result).toContain("85%");
  });

  it("should return status", async () => {
    const result = await autoCompressorPlugin.execute({ action: "status" });
    expect(result).toContain("Total compressions");
  });

  it("should check compression status", async () => {
    const messages = Array(25).fill(null).map((_, i) => ({
      role: "user" as const,
      content: `Message ${i}`,
    }));
    
    const result = await autoCompressorPlugin.execute({
      action: "should_compress",
      messages,
      currentTokens: 90000, // High token count
    });
    
    expect(result).toContain("Should compress");
    expect(result).toContain("true");
  });

  it("should compress messages", async () => {
    const messages = [
      { role: "system" as const, content: "System message" },
      { role: "user" as const, content: "User message 1" },
      { role: "assistant" as const, content: "Assistant response" },
      ...Array(30).fill(null).map((_, i) => ({
        role: "user" as const,
        content: `User message ${i + 2}`,
      })),
    ];
    
    const result = await autoCompressorPlugin.execute({
      action: "compress",
      messages,
    });
    
    expect(result).toContain("Compression complete");
  });
});
