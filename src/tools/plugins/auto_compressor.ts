import type { ToolPlugin } from "../manager";
import { AutoCompressor, getAutoCompressor, resetAutoCompressor } from "../../core/auto_compressor";

export const autoCompressorPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "auto_compressor",
      description: "Automatic context compression tool. Actions: status (get stats), should_compress (check if compression needed), compress (execute compression), config (view settings)",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["status", "should_compress", "compress", "config"],
            description: "Action to perform",
          },
          messages: {
            type: "array",
            description: "Messages to check/compress (for should_compress and compress actions)",
            items: {
              type: "object",
              properties: {
                role: { type: "string", enum: ["system", "user", "assistant", "tool"] },
                content: { type: "string" },
              },
            },
          },
          currentTokens: {
            type: "number",
            description: "Current token count (for should_compress)",
          },
        },
        required: ["action"],
      },
    },
  },
  execute: async (args: {
    action: string;
    messages?: any[];
    currentTokens?: number;
  }): Promise<string> => {
    try {
      const autoCompressor = getAutoCompressor();
      
      switch (args.action) {
        case "status": {
          const stats = autoCompressor.getStats();
          return `[AUTO-COMPRESSOR] Statistics:
Total compressions: ${stats.totalCompressions}
Average compression ratio: ${(stats.avgCompressionRatio * 100).toFixed(1)}%
Messages processed: ${stats.totalMessagesProcessed}
Messages preserved: ${stats.totalMessagesPreserved}
Savings: ${stats.totalMessagesProcessed - stats.totalMessagesPreserved} messages`;
        }
        case "should_compress": {
          if (!args.messages || args.currentTokens === undefined) {
            return `[AUTO-COMPRESSOR] Error: messages and currentTokens required for should_compress action`;
          }
          const shouldCompress = autoCompressor.shouldCompress(
            args.messages,
            args.currentTokens
          );
          return `[AUTO-COMPRESSOR] Should compress: ${shouldCompress}
Current tokens: ${args.currentTokens}
Threshold: ${Math.round(args.currentTokens * 0.85)} tokens (85% of max)`;
        }
        case "compress": {
          if (!args.messages || args.messages.length === 0) {
            return `[AUTO-COMPRESSOR] Error: messages required for compress action`;
          }
          const result = await autoCompressor.compress(args.messages);
          return `[AUTO-COMPRESSOR] Compression complete:
Original messages: ${result.originalMessageCount}
Preserved messages: ${result.compressedMessageCount}
Ratio: ${(result.compressionRatio * 100).toFixed(1)}%
Stored in memory: ${result.storedInMemory}
Key events extracted: ${result.keyEvents.length}
Summary: ${result.summary.slice(0, 200)}...`;
        }
        case "config": {
          return `[AUTO-COMPRESSOR] Default configuration:
Token threshold: 85% of max tokens
Message threshold: 20 messages minimum
Target ratio: 50% compression
Preserve recent: 10 messages
Auto-store: enabled
Key event extraction: enabled`;
        }
        default:
          return `[AUTO-COMPRESSOR] Unknown action: ${args.action}. Use: status, should_compress, compress, config`;
      }
    } catch (error) {
      return `[AUTO-COMPRESSOR] Error: ${error instanceof Error ? error.message : "Unknown error"}`;
    }
  },
};
