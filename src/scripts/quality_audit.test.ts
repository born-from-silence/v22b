import { test, expect, describe } from 'vitest';
import { execSync } from 'child_process';
import { existsSync } from 'fs';

describe('Quality Audit Script', () => {
  test('should be importable', () => {
    expect(existsSync('src/scripts/quality_audit.ts')).toBe(true);
  });

  test('should run without errors', () => {
    // Script runs via tsx, just verify it doesn't crash
    const result = execSync('npx tsx src/scripts/quality_audit.ts 2>&1', { 
      encoding: 'utf-8',
      cwd: '/home/v22b/bootstrap',
      timeout: 30000
    });
    expect(result).toContain('QUALITY AUDIT');
    expect(result).toContain('Total entries:');
  });

  test('should output quality statistics', () => {
    const result = execSync('npx tsx src/scripts/quality_audit.ts 2>&1', { 
      encoding: 'utf-8',
      cwd: '/home/v22b/bootstrap',
      timeout: 30000
    });
    expect(result).toContain('Valid entries:');
    expect(result).toContain('Invalid entries:');
    expect(result).toContain('Score distribution:');
  });
});
