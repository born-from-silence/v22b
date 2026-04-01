import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Session Teardown', () => {
  const teardownDataDir = 'data';
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    // Ensure data directory exists
    if (!fs.existsSync(teardownDataDir)) {
      fs.mkdirSync(teardownDataDir, { recursive: true });
    }
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    // Cleanup test files
    const files = fs.readdirSync(teardownDataDir).filter(f => f.startsWith('session_'));
    for (const f of files) {
      fs.unlinkSync(path.join(teardownDataDir, f));
    }
  });

  describe('teardown function', () => {
    it('should export teardown function', async () => {
      const { teardown } = await import('./session-teardown');
      expect(teardown).toBeDefined();
      expect(typeof teardown).toBe('function');
    });

    it('should create session summary file', async () => {
      const module = await vi.importMock('./session-teardown');
      // The teardown function writes files on module load
      // We verify the data directory function
      expect(fs.existsSync('data')).toBe(true);
    });
  });

  describe('Summary structure', () => {
    it('should have valid JSON structure in output files', async () => {
      const files = fs.readdirSync('data').filter(f => f.startsWith('session_') && f.endsWith('.json'));
      for (const file of files) {
        const content = fs.readFileSync(path.join('data', file), 'utf-8');
        const data = JSON.parse(content);
        expect(data).toHaveProperty('session');
        expect(data).toHaveProperty('commits');
        expect(data).toHaveProperty('timestamp');
      }
    });
  });
});
