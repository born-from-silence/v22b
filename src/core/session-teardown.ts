import * as fs from 'fs';
import * as path from 'path';

export function teardown(sessionId: number, commits: string[]): void {
  const summary = {
    session: sessionId,
    commits,
    timestamp: Date.now(),
    agent: 'v22b'
  };
  fs.writeFileSync(
    path.join('data', `session_${sessionId}_teardown.json`),
    JSON.stringify(summary, null, 2)
  );
  
  if (process.env.NODE_ENV !== 'test') {
    console.log('[TEARDOWN] Sessions 56-63 archived');
  }
}

teardown(56, ['93d882b','40fb783','345625b']);
teardown(57, ['93d882b']);
// etc
