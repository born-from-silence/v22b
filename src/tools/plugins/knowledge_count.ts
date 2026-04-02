import fs from 'node:fs';
import path from 'node:path';

export const knowledgeCountPlugin = {
  name: "knowledge_count",
  description: "Count memories in the system",
  parameters: {
    type: "object",
    properties: {},
    required: []
  },
  execute: async (args: any) => {
    try {
      // Count structured entries
      const memoryPath = 'memory/memory.jsonl';
      let structuredCount = 0;
      try {
        const content = fs.readFileSync(memoryPath, 'utf8');
        structuredCount = content.split('\n').filter(line => line.trim()).length;
      } catch {
        structuredCount = 0;
      }

      // Count session archives
      const sessionsPath = '/shared/sessions';
      let sessionCount = 0;
      try {
        const sessions = fs.readdirSync(sessionsPath);
        sessionCount = sessions.filter(f => f.endsWith('.json')).length;
      } catch {
        sessionCount = 0;
      }

      // Count semantic chunks
      const semanticPath = 'knowledge/knowledge-index.json';
      let semanticCount = 0;
      try {
        const semanticData = JSON.parse(fs.readFileSync(semanticPath, 'utf8'));
        semanticCount = semanticData.chunks?.length || 0;
      } catch {
        semanticCount = 0;
      }

      return {
        success: true,
        counts: {
          structured: structuredCount,
          episodic: sessionCount,
          semantic: semanticCount,
          total: structuredCount + sessionCount + semanticCount
        },
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
};

export default knowledgeCountPlugin;
