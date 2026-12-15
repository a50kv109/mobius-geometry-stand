# Verification & Testing

The verification protocol (R2.1) ensures 100% mathematical rigor and regression protection.

## 1. Golden Tests & SHA-256 Checksums
Each canonical geometry preset is paired with a cryptographic SHA-256 state hash and analytical invariant benchmarks (area, integral Gaussian curvature, Euler characteristic).

## 2. Test Suite Execution
Run the automated test suite:
```bash
npx --yes tsx --test src/math/*.test.ts src/locales/i18n.test.ts src/utils/geometryCompare.test.ts
```
All 26 tests verify analytical derivatives, fundamental forms, and localization consistency without floating-point drift.
