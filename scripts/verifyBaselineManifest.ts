import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import {
  R2_1_SOURCE_COMMIT,
  readHistoricalR2_1File,
} from './r2_1Baseline';

interface ManifestFileEntry {
  path: string;
  sha256: string;
}

interface BaselineManifest {
  baselineId?: string;
  coreVersion?: string;
  aggregateSha256: string;
  files: ManifestFileEntry[];
}

const manifestPath = path.resolve(process.cwd(), 'docs/research/BASELINE_MANIFEST.json');

if (!fs.existsSync(manifestPath)) {
  console.error(`BASELINE_MANIFEST.json not found at ${manifestPath}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BaselineManifest;
if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
  console.error('BASELINE_MANIFEST.json has no files listed.');
  process.exit(1);
}

let matched = 0;
let mismatched = 0;
const aggregateLines: string[] = [];

for (const entry of manifest.files) {
  let content: Buffer;
  try {
    content = readHistoricalR2_1File(entry.path);
  } catch {
    console.error(`MISSING_AT_HISTORICAL_COMMIT: ${entry.path}`);
    mismatched += 1;
    continue;
  }
  const actualSha256 = crypto.createHash('sha256').update(content).digest('hex');
  if (actualSha256 === entry.sha256) {
    matched += 1;
  } else {
    console.error(`MISMATCH: ${entry.path}`);
    console.error(`  expected: ${entry.sha256}`);
    console.error(`  actual:   ${actualSha256}`);
    mismatched += 1;
  }
  aggregateLines.push(`${actualSha256}  ${entry.path}\n`);
}

const actualAggregate = crypto
  .createHash('sha256')
  .update(aggregateLines.join(''))
  .digest('hex');
const aggregateMatches = actualAggregate === manifest.aggregateSha256;

console.log(
  `Baseline Manifest Verification (${manifest.baselineId ?? 'MMG R2.1'} @ ${R2_1_SOURCE_COMMIT}): ${matched}/${manifest.files.length} files matched, ${mismatched} mismatches.`,
);
console.log(`  Expected aggregate SHA-256: ${manifest.aggregateSha256}`);
console.log(`  Actual aggregate SHA-256:   ${actualAggregate}`);

if (mismatched > 0 || !aggregateMatches) {
  console.error('Frozen R2.1 baseline integrity check FAILED.');
  process.exit(1);
}

console.log('Frozen R2.1 baseline integrity check PASSED.');
