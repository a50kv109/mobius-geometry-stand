import { execFileSync } from 'node:child_process';

export const R2_1_SOURCE_COMMIT = '40499de4934811c47b5932f0359c73accb1dc2ad';

export function readHistoricalR2_1File(filePath: string): Buffer {
  return execFileSync(
    'git',
    ['show', `${R2_1_SOURCE_COMMIT}:${filePath}`],
    {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'inherit'],
      maxBuffer: 10 * 1024 * 1024,
    }
  );
}
