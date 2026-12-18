import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';

interface ManifestFileEntry {
  path: string;
  sha256: string;
}

interface ExtendedArchitectureManifest {
  manifestVersion: string;
  architectureVersion: string;
  sourceCommit: string;
  historicalBaselineManifest: string;
  aggregateSha256: string;
  files: ManifestFileEntry[];
}

const manifestPath = path.resolve(
  process.cwd(),
  'docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json'
);

if (!fs.existsSync(manifestPath)) {
  console.error(`EXTENDED_ARCHITECTURE_MANIFEST.json not found at ${manifestPath}`);
  process.exit(1);
}

const manifest = JSON.parse(
  fs.readFileSync(manifestPath, 'utf8')
) as ExtendedArchitectureManifest;

if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
  console.error('EXTENDED_ARCHITECTURE_MANIFEST.json has no files listed.');
  process.exit(1);
}

let matched = 0;
let mismatched = 0;
const aggregateLines: string[] = [];

for (const entry of manifest.files) {
  const fullPath = path.resolve(process.cwd(), entry.path);
  if (!fs.existsSync(fullPath)) {
    console.error(`MISSING: ${entry.path}`);
    mismatched += 1;
    continue;
  }

  const content = fs.readFileSync(fullPath);
  const actualSha256 = crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');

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

console.log(
  `Extended Architecture Manifest Verification (${manifest.architectureVersion} @ ${manifest.sourceCommit}): ${matched}/${manifest.files.length} files matched, ${mismatched} mismatches.`,
);
console.log(`  Historical baseline: ${manifest.historicalBaselineManifest}`);
console.log(`  Expected aggregate SHA-256: ${manifest.aggregateSha256}`);
console.log(`  Actual aggregate SHA-256:   ${actualAggregate}`);

if (mismatched > 0 || actualAggregate !== manifest.aggregateSha256) {
  console.error('Extended architecture manifest verification FAILED.');
  process.exit(1);
}

console.log('Extended architecture manifest verification PASSED.');
