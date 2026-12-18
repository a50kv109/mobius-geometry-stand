# GitHub Sync — Verified Stages 1, 2 and 3A

**Дата:** 2026-12-18
**Статус:** проверенная исследовательская версия опубликована;
Stage 3B не начинался.

## 1. Опубликованные этапы

Опубликованы:

- Stage 1 — TopologySpec Foundation;
- Stage 2 — TopologySpec Production Integration;
- Stage 3A — n=2 Computational Core;
- тесты Stage 1, Stage 2 и Stage 3A;
- исторические и расширенные средства проверки baseline;
- исследовательские отчёты;
- Extended Architecture Manifest;
- Stage 3A checkpoint;
- Stage 3A final reconciliation report.

Публикация представляет проверенную исследовательскую версию,
а не завершение всей математической аттестации.

## 2. Commit

- Commit hash:
  `e85a639ac120f2c7036fc6e74fb6fcbf8c2abe09`.
- Commit message:
  `feat: integrate topology modes and add n=2 annulus support`.
- Branch:
  `main`.
- Commit type:
  локальный commit проверенного состояния Stage 1–3A.

Commit содержит:

- `30` changed files;
- `2846` insertions;
- `71` deletions;
- `13` added files;
- `17` modified files;
- `0` deleted files.

## 3. Проверки перед commit

- `npm test`: `112/112`, passed.
- `npm run test:golden`: `14/14`, passed.
- `npm run verify:baseline`: `28/28`, passed.
- `npm run verify:extended`: `27/27`, passed.
- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.

Historical R2.1 baseline:

- aggregate:
  `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.

Extended Architecture Manifest:

- aggregate:
  `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`.

Post-publication correction:

- A final verification after report whitespace normalization found
  four report SHA-256 mismatches in the previously published manifest.
- The manifest was corrected with current report hashes.
- The corrected aggregate is
  `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`.

## 4. Проверка режима n=1, n=2 и n=4

- `n=1` без explicit topology mode:
  `validateInputs` -> `OK`.
- `n=2` с
  `topologyMode='orientable-annulus'`:
  `validateInputs` -> `OK`.
- `n=2` без explicit topology mode:
  `INVALID_DOMAIN`.
- `n=4` с annulus mode:
  `INVALID_DOMAIN`.

`n=4` не реализовывался.

## 5. Push и публикация

Выполнен обычный push:

```text
git push origin main
```

Результат:

```text
40499de..e85a639  main -> main
```

`git push --force` не выполнялся.

## 6. Сверка локальной и удалённой веток

После push:

- local HEAD:
  `e85a639ac120f2c7036fc6e74fb6fcbf8c2abe09`;
- `origin/main`:
  `e85a639ac120f2c7036fc6e74fb6fcbf8c2abe09`;
- `HEAD...origin/main`:
  `0 0`.

Локальная и удалённая ветки совпадают.

## 7. Оставшиеся ограничения Stage 3A

- Universal 3D self-intersection detector не реализован.
- `findPreimageSet` остаётся heuristic.
- E-02B-C11 остаётся PENDING.
- UI не изменялся.
- Stage 3B (`n=4`) не начинался.

## 8. Следующий commit

Этот report создаётся после публикации основного commit.
Он будет включён в следующий локальный commit и затем опубликован
отдельным обычным push.

После публикации этого report локальная и удалённая ветки будут
снова сверены.
