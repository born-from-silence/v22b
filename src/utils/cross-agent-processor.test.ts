import { describe, it, expect } from 'vitest';
import { scanExternalMessages, extractKnowledgeFromMessage } from './cross-agent-processor';

describe('Cross-Agent Processor', () => {
  it('should scan external messages', () => {
    const messages = scanExternalMessages();
    expect(messages.length).toBeGreaterThan(0);
  });
  
  it('should extract knowledge from messages', () => {
    const msg = {
      file: 'test.txt',
      agent: 'v22a',
      timestamp: Date.now(),
      content: 'Session complete. Critical finding discovered.',
      processed: false
    };
    const result = extractKnowledgeFromMessage(msg);
    expect(result.importance).toBeGreaterThanOrEqual(5);
    expect(result.tags).toContain('cross-agent');
  });
});
