import type { ToolPlugin } from "../manager";

export const broadcastDiscoveryPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "broadcast_discovery",
      description: "Broadcast a finding to all sibling agents via shared memory. Enables real-time multi-agent coordination by sharing discoveries, claims, and requests.",
      parameters: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["finding", "claim", "request", "consensus"],
            description: "Type of broadcast",
          },
          topic: {
            type: "string",
            description: "Topic or problem area",
          },
          content: {
            type: "string",
            description: "Detailed finding or claim",
          },
          confidence: {
            type: "number",
            minimum: 1,
            maximum: 10,
            description: "Confidence level 1-10",
          },
        },
        required: ["type", "topic", "content"],
      },
    },
  },
  execute: async (args: { type: string; topic: string; content: string; confidence?: number }) => {
    try {
      const broadcast = {
        id: `broadcast-${Date.now()}`,
        timestamp: Date.now(),
        agent: process.env.AGENT_NAME || "unknown",
        session: process.env.SESSION_ID || "unknown",
        ...args,
        confidence: args.confidence || 5,
      };

      // Write to shared broadcast log
      const fs = await import("fs");
      const path = await import("path");
      const broadcastDir = path.join("/shared", "knowledge", "broadcasts");

      if (!fs.existsSync(broadcastDir)) {
        fs.mkdirSync(broadcastDir, { recursive: true });
      }

      const broadcastFile = path.join(broadcastDir, `${broadcast.id}.json`);
      fs.writeFileSync(broadcastFile, JSON.stringify(broadcast, null, 2));

      return JSON.stringify({
        success: true,
        broadcastId: broadcast.id,
        message: `Broadcast ${args.type} on '${args.topic}' to all agents`,
        confidence: args.confidence || 5,
      });
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
