# Контрольная точка проекта (`PROJECT_CHECKPOINT`)

**Проект:** Möbius Geometry Stand (`mobius-geometry-stand`)  
**Рубеж консолидации:** `MMG 2.4.2 — Documentation & Experiment Semantics`  
**Дата чекпоинта:** 16 декабря 2026  
**Статус рубежа:** Завершён, проверен и задокументирован без изменений замороженного математического ядра.

---

## 1. Выполненные этапы к текущей точке

| Этап | Суть и результат | Ключевые артефакты |
|---|---|---|
| **Core R2.1 + C1.1** | Замороженное аналитическое/дискретное ядро Мёбиуса, квадратуры GL/Simpson, голономия $2\pi/4\pi$, развёртываемые полосы, `MaterialAddress` (`sha256sum`: `a9a454f5...`) | `src/math/*`, `src/developable/*`, `src/cutting/*` |
| **Stage 1 & 1.1** | Реестр происхождения проверок `Provenance Registry` с разделением Статуса A (`VerificationStatus`) и Статуса B (`IndependenceVerdict`) и детектором циклов | `src/mmgv/provenanceRegistry.ts`, `src/mmgv/types.ts` |
| **Stage 2** | Вычислительный слой `Material / Spatial Metrics`: раздельный CST-тензор деформаций $E$ и пространственные метрики кривизны/нормалей | `src/mmgv/materialSpatialMetrics.ts` |
| **Stage 3** | Шина `GeometryRepresentationBus`: связь 4 представлений (`ANALYTICAL`, `MATERIAL`, `SPATIAL_R3`, `DISCRETE_MESH`), брендированные ID, `1:N` биндинги | `src/mmgv/representationBus.ts` |
| **Stage 4** | Аудит шва Мёбиуса (`CLOSED_SEAM` и `INTENTIONAL_CUT`) по 5 группам проверок | `src/mmgv/seamAudit.ts` |
| **Stage 5** | Прямая 3D/2D визуализация реальной геометрии MMGV: `VisualGeometryBundle`, 5 режимов сетки, 12 цветовых карт (3 разделённых канала), `ElementInspectorPanel` | `src/mmgv/visualGeometry.ts`, `View3D.tsx`, `ParameterSpace2D.tsx`, `ElementInspectorPanel.tsx` |
| **Stage 2.4.1 / 2.4.2** | Адаптивная компоновка, персистентность `localStorage`, пресет «Изгиб по нормали» (`normal_bend`), разделение `CANONICAL_REFERENCE` и `ACTIVE_SPATIAL_STATE`, актуализация документации | `src/utils/workspaceLayout.ts`, `src/App.tsx`, `docs/architecture/*.md` |

---

## 2. Воспроизводимые команды проверки

```bash
# 1. Установка зависимостей и запуск стенда (порт 3000)
npm install
npm run dev

# 2. Проверка типов TypeScript и production-сборка
npm run lint
npm run build

# 3. Полный прогон всех 76 юнит-тестов (ядро + developable + MMGV + layout/compare)
npx tsx --test src/math/*.test.ts src/developable/*.test.ts src/mmgv/*.test.ts src/utils/*.test.ts

# 4. Контрольная сумма замороженного ядра
sha256sum src/math/* src/developable/* src/cutting/* | sha256sum
# Ожидается: a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087
```

---

## 3. Фиксация семантики экспериментов и известные особенности

1. **Эксперимент «Изгиб по нормали» (`normal_bend`):**  
   Реализован как приближённое нормальное смещение амплитуды в $\mathbb{R}^3$, наглядно демонстрирующее геометрическое изменение нормалей и двугранных углов при измерении ненулевой материальной деформации (`||E||_F > 0`), отличаясь от точного шарнирного изометрического изгиба (`createIsometricHingeFoldStrip`).
2. **Раскрытие шва (`intentional_cut`):**  
   Сохраняет материальную идентичность (`MaterialNodeId`) и невязку длин на шве ($\sim 10^{-16}$), но в текущей кинематической модели сдвига граничных вершин порождает измеримую остаточную деформацию переходной зоны (48 граничных треугольников столбца $i = \nu - 1$ с нормой тензора Грина–Лагранжа до 8.23 при $W=1.0$ и 4.45 при $W=0.8$), которая явно диагностируется в Seam Audit и Material Report без занижения метрик.
3. **Разделение состояний (`CANONICAL_REFERENCE` vs `ACTIVE_SPATIAL_STATE`):**  
   Консоль аналитики (`AnalysisConsole.tsx`) явно размечает, относятся ли выводимые характеристики к канонической аналитической геометрии R2.1 или к активному пространственному состоянию.
4. **Персистентность и адаптивность:**  
   Настройки параметров, визуализации, размеры панелей и активные вкладки сохраняются через `localStorage`, а интерфейс атласа и консоли адаптирован для экранов $< 768\text{px}$.
