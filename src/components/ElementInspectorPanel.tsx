/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useI18n } from '../locales/i18n';
import { formatFixedNoNegZero } from '../utils/geometryCompare';
import type { MaterialFaceId } from '../mmgv/types';
import type { VisualFaceHighlight, VisualGeometryBundle } from '../mmgv/visualGeometry';
import { getStage5Labels } from '../mmgv/visualLabels';
import {
  CheckCircle2,
  Compass,
  GitBranch,
  Layers,
  Microscope,
  Scissors,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface ElementInspectorPanelProps {
  visualBundle: VisualGeometryBundle | null;
  faceHighlight: VisualFaceHighlight | null;
  onSelectMaterialFaceId: (faceId: MaterialFaceId) => void;
}

export const ElementInspectorPanel: React.FC<ElementInspectorPanelProps> = ({
  visualBundle,
  faceHighlight,
  onSelectMaterialFaceId,
}) => {
  const { locale } = useI18n();
  const s5 = getStage5Labels(locale);

  if (!visualBundle || !faceHighlight || !faceHighlight.passport) {
    return (
      <div
        data-testid="element-inspector-empty"
        className="bg-[#121926] border border-slate-800 rounded-xl p-4 text-center space-y-1.5"
      >
        <Microscope className="w-6 h-6 text-sky-400 mx-auto" />
        <h3 className="text-sm font-semibold text-white">{s5.inspector.emptyTitle}</h3>
        <p className="text-xs text-slate-400 max-w-lg mx-auto">{s5.inspector.emptyDesc}</p>
      </div>
    );
  }

  const passport = faceHighlight.passport;
  const matPass = passport.materialPassport;
  const spaPass = passport.spatialPassport;
  const discPass = passport.discretePassport;
  const anaPass = passport.analyticalPassport;
  const refEl = matPass?.referenceElement;
  const defEl = matPass?.deformationResult;
  const spaEl = spaPass?.spatialElement;
  const seamAudit = visualBundle.seamAudit;

  const principal = defEl?.value.principalStrains ?? [NaN, NaN];
  const maxShear =
    Number.isFinite(principal[0]) && Number.isFinite(principal[1])
      ? Math.abs(principal[0] - principal[1])
      : NaN;

  return (
    <div data-testid="element-inspector-panel" className="space-y-3">
      {/* Header */}
      <div className="bg-[#121926] border border-slate-800 rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Microscope className="w-4 h-4 text-amber-300" />
              <span>{s5.inspector.title}</span>
            </h3>
            <p className="text-xs text-slate-400">{s5.inspector.subtitle}</p>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200">
              Face #{faceHighlight.faceIndex}
            </span>
            <span
              className={`px-2 py-0.5 rounded border ${
                discPass?.isBoundaryFace
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                  : 'bg-sky-950/60 border-sky-500/40 text-sky-200'
              }`}
            >
              {discPass?.isBoundaryFace ? s5.inspector.boundaryFlag : s5.inspector.interiorFlag}
            </span>
          </div>
        </div>

        {/* IDs & Spatial Bindings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs font-mono">
          <div className="bg-[#0a0e16] border border-slate-800 rounded-lg p-2.5 space-y-1">
            <div className="text-[11px] font-sans font-semibold text-sky-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>{s5.inspector.idsSection}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-sans">{s5.inspector.materialFaceId}:</span>
              <span className="text-amber-200 truncate" title={matPass?.materialFaceId}>
                {matPass?.materialFaceId}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-sans">{s5.inspector.meshFaceId}:</span>
              <span className="text-slate-200 truncate">{discPass?.meshFaceId}</span>
            </div>
            <div className="pt-1 border-t border-slate-800/80">
              <div className="text-[10px] font-sans text-slate-400 mb-0.5">
                {s5.inspector.materialNodes}:
              </div>
              <div className="space-y-0.5 text-[10px] text-slate-300">
                {(matPass?.materialNodeIds ?? []).map((nid, idx) => (
                  <div key={`${nid}-${idx}`} className="truncate">
                    v{idx}: {nid}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#0a0e16] border border-slate-800 rounded-lg p-2.5 space-y-1">
            <div className="text-[11px] font-sans font-semibold text-emerald-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>{s5.inspector.analyticalSection}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-sans">{s5.inspector.canonicalCoords}:</span>
              <span className="text-white">
                ({formatFixedNoNegZero(faceHighlight.centroidUV.u, 4)},{' '}
                {formatFixedNoNegZero(faceHighlight.centroidUV.v, 4)})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-sans">{s5.inspector.materialUuid}:</span>
              <span className="text-sky-300 truncate">
                {refEl?.centroidMaterialAddress?.canonicalPoint.materialUuid ?? '—'}
              </span>
            </div>
            <div className="pt-1 border-t border-slate-800/80">
              <div className="text-[10px] font-sans text-slate-400 mb-0.5">
                {s5.inspector.spatialVertices}:
              </div>
              <div className="space-y-0.5 text-[10px] text-slate-300">
                {(spaPass?.spatialVertexBindings ?? []).map((b) => (
                  <div key={b.spatialVertexId} className="flex justify-between gap-2">
                    <span className="truncate">{b.spatialVertexId}</span>
                    <span className="text-amber-300 shrink-0">[{b.sideTag}]</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Material Edges & Tensor Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-[#121926] border border-slate-800 rounded-xl p-3 space-y-2">
          <div className="text-xs font-semibold text-amber-200">{s5.inspector.edgesSection}</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-sans text-left">
                  <th className="py-1 pr-2">{s5.inspector.edgeCol}</th>
                  <th className="py-1 px-2">{s5.inspector.refLenCol}</th>
                  <th className="py-1 px-2">{s5.inspector.curLenCol}</th>
                  <th className="py-1 pl-2">{s5.inspector.strainCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {[0, 1, 2].map((ei) => {
                  const refLen = refEl?.referenceEdgeLengths[ei] ?? NaN;
                  const curLen = defEl?.value.currentEdgeLengths[ei] ?? NaN;
                  const strain = defEl?.value.edgeRelativeStrains[ei] ?? NaN;
                  return (
                    <tr key={ei}>
                      <td className="py-1 pr-2 text-slate-300">
                        e{ei} ({ei === 0 ? '0-1' : ei === 1 ? '1-2' : '2-0'})
                      </td>
                      <td className="py-1 px-2 text-slate-200">{formatFixedNoNegZero(refLen, 5)}</td>
                      <td className="py-1 px-2 text-white">{formatFixedNoNegZero(curLen, 5)}</td>
                      <td
                        className={`py-1 pl-2 font-semibold ${
                          Math.abs(strain) < 1e-10
                            ? 'text-sky-300'
                            : strain > 0
                            ? 'text-rose-300'
                            : 'text-indigo-300'
                        }`}
                      >
                        {Number.isFinite(strain) ? strain.toExponential(2) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono tabular-nums">
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.refArea}</div>
              <div className="text-slate-100 font-bold">
                {formatFixedNoNegZero(refEl?.referenceArea ?? NaN, 6)}
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.curArea}</div>
              <div className="text-white font-bold">
                {formatFixedNoNegZero(defEl?.value.currentArea ?? NaN, 6)}
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.areaRatioJ}</div>
              <div className="text-sky-300 font-bold">
                {formatFixedNoNegZero(defEl?.value.areaRatioJ ?? NaN, 6)}
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">
                {s5.inspector.greenLagrangeNorm}
              </div>
              <div className="text-amber-300 font-bold">
                {Number.isFinite(defEl?.value.strainFrobeniusNorm)
                  ? defEl!.value.strainFrobeniusNorm.toExponential(2)
                  : '—'}
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">
                {s5.inspector.principalStrains}
              </div>
              <div className="text-slate-200 text-[11px]">
                [{principal[0].toExponential(1)}, {principal[1].toExponential(1)}]
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.maxShearGamma}</div>
              <div className="text-rose-300 font-bold">
                {Number.isFinite(maxShear) ? maxShear.toExponential(2) : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Spatial Embedding & Neighbors */}
        <div className="bg-[#121926] border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="text-xs font-semibold text-emerald-300">{s5.inspector.spatialSection}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.faceNormal}</div>
              <div className="text-white text-[11px]">
                {spaEl
                  ? `(${formatFixedNoNegZero(spaEl.value.normal.x, 3)}, ${formatFixedNoNegZero(
                      spaEl.value.normal.y,
                      3
                    )}, ${formatFixedNoNegZero(spaEl.value.normal.z, 3)})`
                  : '—'}
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">
                {s5.inspector.normalDeviation}
              </div>
              <div className="text-sky-300 font-bold">
                {spaEl && spaEl.value.normalDeviationFromRefRad !== null
                  ? `${((spaEl.value.normalDeviationFromRefRad * 180) / Math.PI).toFixed(3)}°`
                  : '0.000°'}
              </div>
            </div>
          </div>

          <div className="bg-[#0a0e16] border border-slate-800 rounded p-2 space-y-1">
            <div className="text-[10px] font-sans text-slate-400">
              {s5.inspector.vertexCurvatureTitle}
            </div>
            <div className="space-y-0.5 text-[11px] font-mono tabular-nums">
              {(spaPass?.discreteVertexCurvature ?? []).map((vc, idx) => (
                <div key={`${vc.spatialVertexId}-${idx}`} className="flex justify-between gap-2">
                  <span className="text-slate-400 truncate">
                    v{idx} {vc.isBoundary ? '[∂]' : '[int]'}:
                  </span>
                  <span className="text-slate-200 shrink-0">
                    K={Number.isFinite(vc.gaussianCurvature) ? vc.gaussianCurvature.toFixed(4) : '∂'},
                    |H|={Number.isFinite(vc.absMeanCurvature) ? vc.absMeanCurvature.toFixed(4) : '∂'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Neighbor Elements */}
          <div className="bg-[#0a0e16] border border-slate-800 rounded p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-sans text-cyan-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                <span>{s5.inspector.neighborsSection}</span>
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {passport.adjacentElements.adjacentMaterialFaceIds.map((mfId, i) => (
                <button
                  key={mfId}
                  type="button"
                  data-testid={`inspect-neighbor-${i}`}
                  onClick={() => onSelectMaterialFaceId(mfId)}
                  title={s5.inspector.clickNeighborHint}
                  className="px-2 py-1 rounded bg-cyan-950/50 hover:bg-cyan-900/70 border border-cyan-500/40 text-[10px] font-mono text-cyan-200 transition-colors"
                >
                  #{faceHighlight.neighborFaceIndices[i]} · {mfId.split('::').pop()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seam Audit & Provenance Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="bg-[#121926] border border-slate-800 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-rose-400" />
              <span>{s5.inspector.seamAuditSection}</span>
            </span>
            <span
              className={`font-mono text-[10px] px-2 py-0.5 rounded border flex items-center gap-1 ${
                seamAudit.verificationStatus === 'PASSED'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
              }`}
            >
              {seamAudit.verificationStatus === 'PASSED' ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <XCircle className="w-3 h-3" />
              )}
              <span>{seamAudit.verificationStatus}</span>
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.seamModeLabel}</div>
              <div className="text-sky-300">{seamAudit.seamMode}</div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">{s5.inspector.seamMaxGap}</div>
              <div className="text-white">{seamAudit.maxPositionGap.toExponential(2)}</div>
            </div>
            <div className="bg-[#0a0e16] border border-slate-800 rounded p-2">
              <div className="text-[10px] font-sans text-slate-400">
                {s5.inspector.seamEdgeMismatch}
              </div>
              <div className="text-amber-200">
                {seamAudit.maxMaterialEdgeMismatch.toExponential(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#121926] border border-slate-800 rounded-xl p-3 space-y-2">
          <div className="font-semibold text-white flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>{s5.inspector.provenanceSection}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
            {passport.provenance.audits.map((aud) => (
              <div
                key={aud.checkId}
                className="px-2 py-1 rounded bg-[#0a0e16] border border-slate-800 text-slate-200"
              >
                <span className="text-sky-300 font-semibold">{aud.checkId}</span> ·{' '}
                <span className={aud.verificationStatus === 'PASSED' ? 'text-emerald-300' : 'text-rose-300'}>
                  {aud.verificationStatus}
                </span>{' '}
                <span className="text-slate-400">[{aud.independenceVerdict}]</span>
              </div>
            ))}
            {anaPass && (
              <div className="px-2 py-1 rounded bg-[#0a0e16] border border-slate-800 text-slate-400">
                Config: {anaPass.configurationId}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
