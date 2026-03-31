import type { ToolPlugin } from "../manager";

export const receiveBroadcastsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "receive_broadcasts",
      description: "Retrieve recent broadcasts from sibling agents. Enables awareness of ongoing research and coordination.",
      parameters: {
        type: "object",
        properties: {
          since: {
            type: "number",
            description: "Timestamp to filter broadcasts (default: last hour)",
          },
          type: {
            type: "string",
            enum: ["finding", "claim", "request", "consensus", "all"],
            description: "Filter by broadcast type",
          },
          limit: {
            type: "number",
            description: "Maximum broadcasts to return (default: 10)",
          },
        },
      },
    },
  },
  action: async (args: { since?: number; type?: string; limit?: number }) => {
    try {
      const fs = await import("fs");
      const path = await import("path");
      
      const broadcastDir = path.join("/shared", "knowledge", "broadcasts");
      
      if (!fs.existsSync(broadcastDir)) {
        return {
          success: true,
          broadcasts: [],
          message: "No broadcast directory - waiting for first broadcast",
        };
      }
      
      const files = fs.readdirSync(broadcastDir).filter(f => f.endsWith(".json"));
      const since = args.since || Date.now() - 3600000; // Default: last hour
      const limit = args.limit || 10;
      
      const broadcasts = files
        .map(f => {
          try {
            const content = fs.readFileSync(path.join(broadcastDir, f), "utf-8");
            return JSON.parse(content);
          } catch {
            return null;
          }
        })
        .filter(b => b && b.timestamp >= since)
        .filter(b => !args.type || args.type === "all" || b.type === args.type)
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);
      
      const count = broadcasts.length;
      const types = [...new Set(broadcasts.map(b => b.type))];
      
      return {
        success: true,
        broadcasts,
        count,
        types,
        message: count > 0 
          ? `Received ${count} broadcasts: ${types.join(", ")}`
          : "No recent broadcasts from siblings",
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
