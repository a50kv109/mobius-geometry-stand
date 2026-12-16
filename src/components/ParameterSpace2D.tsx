/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import type { MobiusParams, Point2D } from '../types';
import { computeLocalMetrics } from '../math/mobius';
import { useI18n } from '../locales/i18n';
import type { SliceConfig } from './ParameterRail';
import { formatFixedNoNegZero } from '../utils/geometryCompare';
import type {
  VisualColorBufferResult,
  VisualColorMode,
  VisualFaceHighlight,
  VisualGeometryBundle,
} from '../mmgv/visualGeometry';
import { Maximize2, Minimize2 } from 'lucide-react';

interface ParameterSpace2DProps {
  params: MobiusParams;
  colorMode?: VisualColorMode | 'wireframe';
  visualBundle?: VisualGeometryBundle | null;
  visualColors?: VisualColorBufferResult | null;
  selectedPoint: Point2D | null;
  selectedFaceIndex?: number | null;
  faceHighlight?: VisualFaceHighlight | null;
  onSelectPoint: (pt: Point2D) => void;
  compact?: boolean;
  sliceConfig?: SliceConfig;
  onToggleExpand?: () => void;
}

export const ParameterSpace2D: React.FC<ParameterSpace2DProps> = ({
  params,
  colorMode = 'gaussian',
  visualBundle = null,
  visualColors = null,
  selectedPoint,
  selectedFaceIndex = null,
  faceHighlight = null,
  onSelectPoint,
  compact = false,
  sliceConfig,
  onToggleExpand,
}) => {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, width, height);

    const padL = compact ? 32 : 84;
    const padR = compact ? 18 : 36;
    const padT = compact ? 14 : 30;
    const padB = compact ? 24 : 50;
    const plotWidth = width - padL - padR;
    const plotHeight = height - padT - padB;

    const mapU = (u: number) => padL + (u / (2 * Math.PI)) * plotWidth;
    const mapV = (v: number) => padT + ((1 - v) / 2) * plotHeight;

    // 1. Заливка треугольников из реального MMGV VisualGeometryBundle & VisualColorBufferResult
    if (visualBundle && visualColors && visualBundle.faceCount > 0) {
      const { faceUVs, faceCount } = visualBundle;
      const { colors } = visualColors;

      for (let f = 0; f < faceCount; f++) {
        const tri = faceUVs[f];
        const r = Math.round(colors[f * 9] * 255);
        const g = Math.round(colors[f * 9 + 1] * 255);
        const b = Math.round(colors[f * 9 + 2] * 255);

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.72)`;
        ctx.beginPath();
        ctx.moveTo(mapU(tri[0][0]), mapV(tri[0][1]));
        ctx.lineTo(mapU(tri[1][0]), mapV(tri[1][1]));
        ctx.lineTo(mapU(tri[2][0]), mapV(tri[2][1]));
        ctx.closePath();
        ctx.fill();
      }

      // Тонкая сетка дискретной триангуляции в развёрнутом режиме (и лёгкая в компактном)
      ctx.strokeStyle = compact ? 'rgba(15, 23, 42, 0.38)' : 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = compact ? 0.5 : 0.75;
      ctx.beginPath();
      for (let f = 0; f < faceCount; f++) {
        const tri = faceUVs[f];
        const x0 = mapU(tri[0][0]);
        const y0 = mapV(tri[0][1]);
        const x1 = mapU(tri[1][0]);
        const y1 = mapV(tri[1][1]);
        const x2 = mapU(tri[2][0]);
        const y2 = mapV(tri[2][1]);
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
      }
      ctx.stroke();
    } else if (colorMode === 'gaussian' || colorMode === 'mean') {
      // Fallback аналитической тепловой карты
      const cols = compact ? 48 : 80;
      const rows = compact ? 16 : 24;
      const vals = new Float64Array(cols * rows);
      let minVal = Infinity;
      let maxVal = -Infinity;

      for (let i = 0; i < cols; i++) {
        const u = ((i + 0.5) / cols) * 2 * Math.PI;
        for (let j = 0; j < rows; j++) {
          const v = 1 - ((j + 0.5) / rows) * 2;
          const m = computeLocalMetrics(u, v, params);
          const val = colorMode === 'gaussian' ? m.K : m.absH;
          vals[i * rows + j] = val;
          if (Number.isFinite(val)) {
            if (val < minVal) minVal = val;
            if (val > maxVal) maxVal = val;
          }
        }
      }

      if (!Number.isFinite(minVal) || Math.abs(maxVal - minVal) < 1e-9) {
        minVal = -1;
        maxVal = 1;
      }

      const cellW = plotWidth / cols + 0.6;
      const cellH = plotHeight / rows + 0.6;

      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const val = vals[i * rows + j];
          const norm = Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal)));
          const r = Math.round(255 * Math.min(1, Math.max(0, 1.5 * norm - 0.1)));
          const g = Math.round(255 * Math.min(1, Math.max(0, 1.15 - 2.0 * Math.abs(norm - 0.5))));
          const b = Math.round(255 * Math.min(1, Math.max(0, 1.4 * (1 - norm))));
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.58)`;
          ctx.fillRect(
            padL + (i / cols) * plotWidth,
            padT + (j / rows) * plotHeight,
            cellW,
            cellH
          );
        }
      }
    }

    // Координатная сетка
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const x = padL + (i / 8) * plotWidth;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotHeight);
      ctx.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const y = padT + (j / 4) * plotHeight;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotWidth, y);
      ctx.stroke();
    }

    // Centerline v = 0
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotHeight / 2);
    ctx.lineTo(padL + plotWidth, padT + plotHeight / 2);
    ctx.stroke();
    ctx.restore();

    // Active slice guide line
    if (sliceConfig?.enabled) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      if (sliceConfig.mode === 'u') {
        const sx = mapU(sliceConfig.uValue);
        ctx.moveTo(sx, padT);
        ctx.lineTo(sx, padT + plotHeight);
      } else {
        const sy = mapV(sliceConfig.vValue);
        ctx.moveTo(padL, sy);
        ctx.lineTo(padL + plotWidth, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Подсветка соседних и выбранного треугольника (синхронизация 3D <-> 2D)
    if (faceHighlight) {
      // Соседние треугольники в голубой рамке
      for (const nTri of faceHighlight.neighborCornersUV) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = compact ? 1.2 : 1.75;
        ctx.beginPath();
        ctx.moveTo(mapU(nTri[0][0]), mapV(nTri[0][1]));
        ctx.lineTo(mapU(nTri[1][0]), mapV(nTri[1][1]));
        ctx.lineTo(mapU(nTri[2][0]), mapV(nTri[2][1]));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Выделенный треугольник в яркой золотой рамке
      const selTri = faceHighlight.cornersUV;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = compact ? 2 : 2.5;
      ctx.beginPath();
      ctx.moveTo(mapU(selTri[0][0]), mapV(selTri[0][1]));
      ctx.lineTo(mapU(selTri[1][0]), mapV(selTri[1][1]));
      ctx.lineTo(mapU(selTri[2][0]), mapV(selTri[2][1]));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 3 угловые вершины
      ctx.fillStyle = '#fef08a';
      for (const [cu, cv] of selTri) {
        ctx.beginPath();
        ctx.arc(mapU(cu), mapV(cv), compact ? 2.5 : 3.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }

    // Boundary edges v = +1, -1
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL + plotWidth, padT);
    ctx.moveTo(padL, padT + plotHeight);
    ctx.lineTo(padL + plotWidth, padT + plotHeight);
    ctx.stroke();

    // Antiperiodic Seam Boundaries u = 0 and u = 2pi
    ctx.save();
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotHeight);
    ctx.moveTo(padL + plotWidth, padT);
    ctx.lineTo(padL + plotWidth, padT + plotHeight);
    ctx.stroke();
    ctx.restore();

    // Orientation arrows showing inversion v -> -v
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.moveTo(padL, padT + 10);
    ctx.lineTo(padL - 4, padT + 18);
    ctx.lineTo(padL + 4, padT + 18);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(padL + plotWidth, padT + plotHeight - 10);
    ctx.lineTo(padL + plotWidth - 4, padT + plotHeight - 18);
    ctx.lineTo(padL + plotWidth + 4, padT + plotHeight - 18);
    ctx.closePath();
    ctx.fill();

    // Coordinate Labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = compact ? '10px "IBM Plex Mono", monospace' : '11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    const seamTag = t.stage.atlasSeamLabel;
    ctx.fillText(
      compact ? '0' : `0 (${seamTag})`,
      padL + (compact ? 4 : 0),
      padT + plotHeight + 15
    );
    ctx.fillText('π', padL + plotWidth / 2, padT + plotHeight + 15);
    ctx.fillText(
      compact ? '2π' : `2π (${seamTag})`,
      padL + plotWidth - (compact ? 4 : 0),
      padT + plotHeight + 15
    );
    if (!compact) {
      ctx.fillText(t.stage.atlasAxisHint, padL + plotWidth / 2, padT + plotHeight + 36);
    }

    ctx.textAlign = 'right';
    ctx.fillText('+1', padL - 6, padT + 5);
    ctx.fillText('0', padL - 6, padT + plotHeight / 2 + 4);
    ctx.fillText('-1', padL - 6, padT + plotHeight + 4);

    // Selected point marker
    if (selectedPoint) {
      const px = mapU(selectedPoint.u);
      const py = mapV(selectedPoint.v);

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(px, py, compact ? 4.2 : 5.8, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (selectedPoint.u < 0.25 || selectedPoint.u > 2 * Math.PI - 0.25) {
        const twinU = selectedPoint.u < Math.PI ? 2 * Math.PI : 0;
        const twinPx = mapU(twinU);
        const twinPy = mapV(-selectedPoint.v);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(twinPx, twinPy, compact ? 3.5 : 5, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }, [
    params,
    colorMode,
    visualBundle,
    visualColors,
    selectedPoint,
    selectedFaceIndex,
    faceHighlight,
    compact,
    sliceConfig,
    t.stage.atlasAxisHint,
    t.stage.atlasSeamLabel,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const padL = compact ? 32 : 84;
    const padR = compact ? 18 : 36;
    const padT = compact ? 14 : 30;
    const padB = compact ? 24 : 50;
    const plotWidth = canvas.width - padL - padR;
    const plotHeight = canvas.height - padT - padB;

    if (x >= padL && x <= padL + plotWidth && y >= padT && y <= padT + plotHeight) {
      const u = ((x - padL) / plotWidth) * 2 * Math.PI;
      const v = 1 - 2 * ((y - padT) / plotHeight);
      onSelectPoint({
        u: Math.max(0, Math.min(2 * Math.PI, u)),
        v: Math.max(-1, Math.min(1, v)),
      });
    }
  };

  if (compact) {
    return (
      <div className="bg-[#0d121b]/95 border border-slate-700/90 rounded-lg p-2 shadow-xl space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-200 uppercase tracking-wider truncate">
            {t.stage.atlasTitle}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-mono text-sky-300 tabular-nums">
              {selectedFaceIndex !== null && selectedFaceIndex !== undefined
                ? `#${selectedFaceIndex} · `
                : ''}
              {selectedPoint
                ? `${formatFixedNoNegZero(selectedPoint.u, 2)}, ${formatFixedNoNegZero(
                    selectedPoint.v,
                    2
                  )}`
                : t.stage.atlasClickHint}
            </span>
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-label={t.stage.atlasFullscreenOpen}
                title={t.stage.atlasFullscreenOpen}
                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={290}
          height={145}
          onClick={handleCanvasClick}
          data-testid="mobius-2d-canvas-compact"
          aria-label={t.stage.atlasTitle}
          className="cursor-crosshair w-full h-auto rounded border border-slate-800 bg-[#070a10]"
        />
      </div>
    );
  }

  return (
    <div className="bg-[#0d121b]/95 border border-slate-700 rounded-xl p-4 shadow-2xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {t.stage.atlasTitle} [0, 2π] × [-1, 1]
          </h3>
          <p className="text-xs text-slate-400">{t.stage.atlasAxisHint}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectPoint({ u: Math.PI, v: 0 })}
            className="text-xs text-sky-300 hover:text-white bg-sky-950/60 px-2.5 py-1 rounded border border-sky-500/40"
          >
            {t.stage.atlasCenterBtn}
          </button>
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={t.stage.atlasFullscreenClose}
              className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={760}
        height={390}
        onClick={handleCanvasClick}
        data-testid="mobius-2d-canvas"
        aria-label={t.stage.atlasTitle}
        className="cursor-crosshair w-full h-auto rounded-lg border border-slate-800 bg-[#070a10]"
      />
    </div>
  );
};
