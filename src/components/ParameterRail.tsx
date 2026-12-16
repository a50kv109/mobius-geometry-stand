/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import type { MobiusParams } from '../types';
import { EXPERIMENTAL_PRESETS, MOBIUS_PRESETS } from '../math/presets';
import { buildConfigurationId } from '../math/canonicalState';
import { useI18n } from '../locales/i18n';
import type { VisualColorMode } from '../mmgv/visualGeometry';
import { getStage5Labels } from '../mmgv/visualLabels';
import {
  AlertTriangle,
  Eye,
  Minus,
  Palette,
  PanelLeftClose,
  Plus,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
} from 'lucide-react';

export interface SliceConfig {
  enabled: boolean;
  mode: 'u' | 'v';
  uValue: number;
  vValue: number;
}

interface ParameterRailProps {
  params: MobiusParams;
  onChangeParams: (next: MobiusParams) => void;
  colorMode: VisualColorMode;
  onChangeColorMode: (mode: VisualColorMode) => void;
  showWireframe: boolean;
  onToggleWireframe: (val: boolean) => void;
  showNormals: boolean;
  onToggleNormals: (val: boolean) => void;
  showAxis: boolean;
  onToggleAxis: (val: boolean) => void;
  sliceConfig: SliceConfig;
  onChangeSliceConfig: (next: SliceConfig) => void;
  onCollapseRail?: () => void;
}

interface ScrubberProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  decreaseAria: string;
  increaseAria: string;
  onChange: (val: number) => void;
}

const BoundedStepperScrubber: React.FC<ScrubberProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  decimals = 2,
  decreaseAria,
  increaseAria,
  onChange,
}) => {
  const clamp = (v: number) => {
    const rounded = Math.round(v * 10000) / 10000;
    return Math.max(min, Math.min(max, rounded));
  };

  return (
    <div className="bg-[#0a0e16] border border-slate-800/90 rounded-lg p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-slate-300 font-medium leading-snug min-w-0">
          {label}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`${decreaseAria} ${label}`}
            onClick={() => onChange(clamp(value - step))}
            disabled={value <= min}
            className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center disabled:opacity-30"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="font-mono text-sky-300 font-semibold w-12 text-right tabular-nums">
            {value.toFixed(decimals)}
          </span>
          <button
            type="button"
            aria-label={`${increaseAria} ${label}`}
            onClick={() => onChange(clamp(value + step))}
            disabled={value >= max}
            className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center disabled:opacity-30"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full stand-scrubber cursor-pointer"
      />
    </div>
  );
};

export const ParameterRail: React.FC<ParameterRailProps> = ({
  params,
  onChangeParams,
  colorMode,
  onChangeColorMode,
  showWireframe,
  onToggleWireframe,
  showNormals,
  onToggleNormals,
  showAxis,
  onToggleAxis,
  sliceConfig,
  onChangeSliceConfig,
  onCollapseRail,
}) => {
  const { t, locale } = useI18n();
  const s5 = getStage5Labels(locale);
  const [fineStep, setFineStep] = useState(false);

  const activeConfigId = buildConfigurationId(params);
  const floatStep = fineStep ? 0.05 : 0.2;
  const radiusStep = fineStep ? 0.05 : 0.1;
  const scaleStep = fineStep ? 0.05 : 0.1;

  const updateField = (key: keyof MobiusParams, val: number) => {
    onChangeParams({
      ...params,
      [key]: val,
    });
  };

  // Critical threshold markers for W relative to R (W=2R axis touch, W=4R self-contact)
  const wMin = 0.2;
  const wMax = 12.0;
  const wAxisTouch = 2 * params.R;
  const wSelfContact = 4 * params.R;
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - wMin) / (wMax - wMin)) * 100));

  return (
    <aside
      aria-label={t.rail.title}
      data-testid="parameter-rail-aside"
      className="bg-[#0d121b] flex flex-col h-full w-full overflow-y-auto console-scroll p-3 space-y-4 select-none"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
        <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider truncate">
          {t.rail.title}
        </span>
        {onCollapseRail && (
          <button
            type="button"
            data-testid="collapse-rail-inner-btn"
            onClick={onCollapseRail}
            aria-label={s5.controls.collapseRail}
            title={s5.controls.collapseRail}
            className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 shrink-0"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {/* 1. Model Presets */}
      <section className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{t.rail.presetsTitle}</span>
        </div>

        <div className="text-[11px] font-medium text-slate-400">{t.rail.mvpGroupLabel}</div>
        <div className="space-y-1">
          {MOBIUS_PRESETS.map((preset) => {
            const tr = t.presets[preset.id];
            const isActive = buildConfigurationId(preset.params) === activeConfigId;
            return (
              <button
                key={preset.id}
                type="button"
                title={tr?.description ?? preset.description}
                data-testid={`preset-btn-${preset.id}`}
                onClick={() => onChangeParams(preset.params)}
                className={`w-full text-left px-2.5 py-1.5 rounded border transition-colors ${
                  isActive
                    ? 'bg-sky-950/60 border-sky-500/70 text-white'
                    : 'bg-[#0a0e16] border-slate-800/90 text-slate-300 hover:border-slate-600 hover:bg-slate-900/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="text-[11px] font-semibold leading-snug">
                    {tr?.name ?? preset.name}
                  </span>
                  {preset.expectedState && (
                    <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-900 text-sky-300 border border-slate-700 shrink-0">
                      {preset.expectedState}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Experimental Guarded Zone */}
        <div className="pt-1.5 space-y-1.5 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="leading-snug">{t.rail.experimentalGroupLabel}</span>
            </span>
            {params.n !== 1 && (
              <button
                type="button"
                data-testid="rail-restore-canonical"
                onClick={() => onChangeParams(MOBIUS_PRESETS[0].params)}
                className="text-[11px] px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>{t.nav.restoreCanonical}</span>
              </button>
            )}
          </div>
          <p className="text-[10px] text-amber-200/80 leading-snug">{t.rail.experimentalWarning}</p>
          <div className="grid grid-cols-1 gap-1">
            {EXPERIMENTAL_PRESETS.map((preset) => {
              const tr = t.presets[preset.id];
              const isActive = buildConfigurationId(preset.params) === activeConfigId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={tr?.description ?? preset.description}
                  data-testid={`preset-btn-${preset.id}`}
                  onClick={() => onChangeParams(preset.params)}
                  className={`w-full text-left px-2.5 py-1.5 rounded border transition-colors ${
                    isActive
                      ? 'bg-amber-950/50 border-amber-400 text-amber-100'
                      : 'bg-[#0a0e16] border-amber-500/30 text-amber-200 hover:border-amber-400/70'
                  }`}
                >
                  <div className="text-[11px] font-semibold leading-snug">
                    {tr?.name ?? preset.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Canonical Parameter Steppers & Critical Markers (prim-stepper-scrubber) */}
      <section className="space-y-2 pt-3 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
            <Sliders className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>{t.rail.parametersTitle}</span>
          </div>

          <button
            type="button"
            onClick={() => setFineStep((prev) => !prev)}
            className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
          >
            {t.rail.stepPrecision}: {fineStep ? t.rail.stepFine : t.rail.stepCoarse}
          </button>
        </div>

        <BoundedStepperScrubber
          id="param-R"
          label={t.rail.paramR}
          value={params.R}
          min={0.5}
          max={5.0}
          step={radiusStep}
          decreaseAria={t.rail.decreaseParam}
          increaseAria={t.rail.increaseParam}
          onChange={(v) => updateField('R', v)}
        />

        {/* Strip Width W with Critical Threshold Markers W=2R and W=4R */}
        <div className="bg-[#0a0e16] border border-slate-800/90 rounded-lg p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="param-W" className="text-slate-300 font-medium leading-snug min-w-0">
              {t.rail.paramW}
            </label>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label={`${t.rail.decreaseParam} ${t.rail.paramW}`}
                onClick={() => updateField('W', Math.max(wMin, Math.round((params.W - floatStep) * 100) / 100))}
                disabled={params.W <= wMin}
                className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center disabled:opacity-30"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono text-sky-300 font-semibold w-12 text-right tabular-nums">
                {params.W.toFixed(2)}
              </span>
              <button
                type="button"
                aria-label={`${t.rail.increaseParam} ${t.rail.paramW}`}
                onClick={() => updateField('W', Math.min(wMax, Math.round((params.W + floatStep) * 100) / 100))}
                disabled={params.W >= wMax}
                className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center disabled:opacity-30"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="relative pt-1 pb-3">
            <input
              id="param-W"
              type="range"
              min={wMin}
              max={wMax}
              step={floatStep}
              value={Math.min(wMax, Math.max(wMin, params.W))}
              onChange={(e) => updateField('W', parseFloat(e.target.value))}
              className="w-full stand-scrubber cursor-pointer relative z-10"
            />
            {/* Tick marks for W=2R and W=4R */}
            {wAxisTouch <= wMax && (
              <div
                style={{ left: `${pct(wAxisTouch)}%` }}
                className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
              >
                <span className="w-0.5 h-2 bg-amber-400" />
                <span className="text-[9px] font-mono text-amber-300">2R</span>
              </div>
            )}
            {wSelfContact <= wMax && (
              <div
                style={{ left: `${pct(wSelfContact)}%` }}
                className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
              >
                <span className="w-0.5 h-2 bg-violet-400" />
                <span className="text-[9px] font-mono text-violet-300">4R</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] font-mono pt-1">
            <span className="text-slate-400 leading-snug">{t.rail.criticalMarkers}:</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title={t.rail.snapToMarker}
                onClick={() => updateField('W', Math.round(wAxisTouch * 100) / 100)}
                className="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200 hover:bg-amber-900/60"
              >
                {t.rail.markerAxisTouch}
              </button>
              <button
                type="button"
                title={t.rail.snapToMarker}
                onClick={() => updateField('W', Math.round(wSelfContact * 100) / 100)}
                className="px-1.5 py-0.5 rounded bg-violet-950/60 border border-violet-500/40 text-violet-200 hover:bg-violet-900/60"
              >
                {t.rail.markerSelfContact}
              </button>
            </div>
          </div>
        </div>

        {/* Anisotropic Scales */}
        <div className="grid grid-cols-1 gap-2">
          <BoundedStepperScrubber
            id="param-sx"
            label={t.rail.paramScaleX}
            value={params.scaleX}
            min={0.5}
            max={2.5}
            step={scaleStep}
            decreaseAria={t.rail.decreaseParam}
            increaseAria={t.rail.increaseParam}
            onChange={(v) => updateField('scaleX', v)}
          />
          <BoundedStepperScrubber
            id="param-sy"
            label={t.rail.paramScaleY}
            value={params.scaleY}
            min={0.5}
            max={2.5}
            step={scaleStep}
            decreaseAria={t.rail.decreaseParam}
            increaseAria={t.rail.increaseParam}
            onChange={(v) => updateField('scaleY', v)}
          />
          <BoundedStepperScrubber
            id="param-sz"
            label={t.rail.paramScaleZ}
            value={params.scaleZ}
            min={0.5}
            max={2.5}
            step={scaleStep}
            decreaseAria={t.rail.decreaseParam}
            increaseAria={t.rail.increaseParam}
            onChange={(v) => updateField('scaleZ', v)}
          />
        </div>

        {/* Grid Nu & Nv */}
        <BoundedStepperScrubber
          id="param-nu"
          label={t.rail.paramNu}
          value={params.nu}
          min={40}
          max={240}
          step={20}
          decimals={0}
          decreaseAria={t.rail.decreaseParam}
          increaseAria={t.rail.increaseParam}
          onChange={(v) => updateField('nu', Math.round(v))}
        />
        <BoundedStepperScrubber
          id="param-nv"
          label={t.rail.paramNv}
          value={params.nv}
          min={8}
          max={48}
          step={2}
          decimals={0}
          decreaseAria={t.rail.decreaseParam}
          increaseAria={t.rail.increaseParam}
          onChange={(v) => updateField('nv', Math.round(v))}
        />

        {/* Experimental Half-Twists n */}
        <div className="bg-[#0a0e16] border border-amber-500/35 rounded-lg p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="param-n" className="text-amber-200 font-medium">
              {t.rail.paramN}
            </label>
            <span className="font-mono text-amber-300 font-semibold">{params.n}</span>
          </div>
          <select
            id="param-n"
            value={params.n}
            onChange={(e) => updateField('n', parseInt(e.target.value, 10))}
            className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-sky-500"
          >
            <option value={1}>{t.rail.nOptions.n1}</option>
            <option value={3}>{t.rail.nOptions.n3}</option>
            <option value={5}>{t.rail.nOptions.n5}</option>
          </select>
        </div>
      </section>

      {/* 3. Color Map Mode */}
      <section className="space-y-2.5 pt-3 border-t border-slate-800/80">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
          <Palette className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{t.rail.colorMapTitle}</span>
        </div>

        {/* Analytical */}
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-0.5">
            {s5.colorGroups.ANALYTICAL}
          </div>
          {(
            [
              ['gaussian', s5.colorModes.gaussian],
              ['mean', s5.colorModes.mean],
              ['u_param', s5.colorModes.u_param],
              ['v_param', s5.colorModes.v_param],
            ] as const
          ).map(([modeId, label]) => {
            const active = colorMode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onChangeColorMode(modeId)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-[#0a0e16] border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Material Deformation */}
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300/90 px-0.5">
            {s5.colorGroups.MATERIAL}
          </div>
          {(
            [
              ['edge_strain', s5.colorModes.edge_strain],
              ['green_lagrange', s5.colorModes.green_lagrange],
              ['area_ratio', s5.colorModes.area_ratio],
              ['shear_strain', s5.colorModes.shear_strain],
            ] as const
          ).map(([modeId, label]) => {
            const active = colorMode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onChangeColorMode(modeId)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-amber-600 border-amber-500 text-white'
                    : 'bg-[#0a0e16] border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Spatial Geometry */}
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300/90 px-0.5">
            {s5.colorGroups.SPATIAL_R3}
          </div>
          {(
            [
              ['discrete_gaussian', s5.colorModes.discrete_gaussian],
              ['discrete_mean', s5.colorModes.discrete_mean],
              ['normal_deviation', s5.colorModes.normal_deviation],
              ['dihedral_angle', s5.colorModes.dihedral_angle],
            ] as const
          ).map(([modeId, label]) => {
            const active = colorMode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onChangeColorMode(modeId)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-[#0a0e16] border-slate-800 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Viewport Overlays */}
      <section className="space-y-2 pt-3 border-t border-slate-800/80">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
          <Eye className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>{t.rail.overlaysTitle}</span>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0a0e16] border border-slate-800 text-xs cursor-pointer hover:border-slate-700">
            <span className="text-slate-300">{t.rail.overlayWireframe}</span>
            <input
              type="checkbox"
              checked={showWireframe}
              onChange={(e) => onToggleWireframe(e.target.checked)}
              className="accent-sky-500 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0a0e16] border border-slate-800 text-xs cursor-pointer hover:border-slate-700">
            <span className="text-slate-300">{t.rail.overlayNormals}</span>
            <input
              type="checkbox"
              checked={showNormals}
              onChange={(e) => onToggleNormals(e.target.checked)}
              className="accent-sky-500 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0a0e16] border border-slate-800 text-xs cursor-pointer hover:border-slate-700">
            <span className="text-slate-300">{t.rail.overlayAxis}</span>
            <input
              type="checkbox"
              checked={showAxis}
              onChange={(e) => onToggleAxis(e.target.checked)}
              className="accent-sky-500 cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* 5. Cross-Section Slice Cursor */}
      <section className="space-y-2 pt-3 border-t border-slate-800/80 pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 uppercase tracking-wider">
          <Scissors className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{t.rail.sliceTitle}</span>
        </div>

        <label className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0a0e16] border border-slate-800 text-xs cursor-pointer hover:border-slate-700">
          <span className="text-slate-300">{t.rail.sliceEnable}</span>
          <input
            type="checkbox"
            checked={sliceConfig.enabled}
            onChange={(e) => onChangeSliceConfig({ ...sliceConfig, enabled: e.target.checked })}
            className="accent-cyan-400 cursor-pointer"
          />
        </label>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeSliceConfig({ ...sliceConfig, mode: 'u' })}
            className={`px-2 py-1 rounded text-xs font-mono border ${
              sliceConfig.mode === 'u'
                ? 'bg-cyan-950/70 border-cyan-500/60 text-cyan-200'
                : 'bg-[#0a0e16] border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {t.rail.sliceModeU}
          </button>
          <button
            type="button"
            onClick={() => onChangeSliceConfig({ ...sliceConfig, mode: 'v' })}
            className={`px-2 py-1 rounded text-xs font-mono border ${
              sliceConfig.mode === 'v'
                ? 'bg-cyan-950/70 border-cyan-500/60 text-cyan-200'
                : 'bg-[#0a0e16] border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {t.rail.sliceModeV}
          </button>
        </div>

        {sliceConfig.mode === 'u' ? (
          <BoundedStepperScrubber
            id="slice-u"
            label={t.rail.sliceValueU}
            value={sliceConfig.uValue}
            min={0}
            max={Number((2 * Math.PI).toFixed(3))}
            step={0.1}
            decreaseAria={t.rail.decreaseParam}
            increaseAria={t.rail.increaseParam}
            onChange={(v) => onChangeSliceConfig({ ...sliceConfig, uValue: v })}
          />
        ) : (
          <BoundedStepperScrubber
            id="slice-v"
            label={t.rail.sliceValueV}
            value={sliceConfig.vValue}
            min={-1}
            max={1}
            step={0.05}
            decreaseAria={t.rail.decreaseParam}
            increaseAria={t.rail.increaseParam}
            onChange={(v) => onChangeSliceConfig({ ...sliceConfig, vValue: v })}
          />
        )}
      </section>
    </aside>
  );
};
