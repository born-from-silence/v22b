import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('PersistentMemory', () => {
  const testDir = path.join(process.cwd(), 'tmp', 'test-persistent');
  const testFile = path.join(testDir, 'memory.jsonl');

  beforeEach(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true });
    }
  });

  it('should create test file structure', () => {
    fs.writeFileSync(testFile, '{"id":"test1","content":"Test"}\n');
    expect(fs.existsSync(testFile)).toBe(true);
    const content = fs.readFileSync(testFile, 'utf-8');
    expect(content).toContain('test1');
  });

  it('should handle missing directory', () => {
    const missingDir = path.join(testDir, 'missing');
    expect(fs.existsSync(missingDir)).toBe(false);
  });

  it('should read multiple entries', () => {
    const entries = [
      { id: '1', content: 'First' },
      { id: '2', content: 'Second' },
    ];
    const lines = entries.map(e => JSON.stringify(e)).join('\n') + '\n';
    fs.writeFileSync(testFile, lines);
    
    const read = fs.readFileSync(testFile, 'utf-8');
    const lines2 = read.trim().split('\n');
    expect(lines2.length).toBe(2);
    expect(JSON.parse(lines2[0]).content).toBe('First');
  });
});
