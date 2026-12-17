import process from 'node:process';
import { MOBIUS_PRESETS } from '../src/math/presets';
import { runGoldenTests } from '../src/math/verification';

const canonicalPreset = MOBIUS_PRESETS[0];
const results = runGoldenTests(canonicalPreset.params);

let passed = 0;
let failed = 0;
let pending = 0;

console.log(
  `Running MMG Golden Tests (GT-01..GT-14) on preset "${canonicalPreset.id}" (R=${canonicalPreset.params.R}, W=${canonicalPreset.params.W}, n=${canonicalPreset.params.n}, ${canonicalPreset.params.nu}x${canonicalPreset.params.nv})...`,
);

for (const item of results) {
  if (item.status === 'PASSED') {
    passed += 1;
  } else if (item.status === 'PENDING') {
    pending += 1;
  } else {
    failed += 1;
  }
  const detailText = item.details ?? item.description;
  console.log(
    `  [${item.status}] ${item.id} (${item.testScope} | ${item.epistemicTag}): ${item.name} — ${detailText}`,
  );
}

console.log(
  `Golden Tests Summary: total=${results.length}, passed=${passed}, failed=${failed}, pending=${pending}`,
);

if (failed > 0 || passed !== results.length) {
  console.error('Golden Tests verification failed: not all canonical Golden Tests passed.');
  process.exit(1);
}
