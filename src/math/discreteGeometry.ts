/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * INDEPENDENT DISCRETE MESH GEOMETRY ENGINE (R2.1 B1)
 *
 * STRICT ISOLATION INVARIANT:
 * This module MUST NOT import mobius.ts, quadrature.ts, holonomy.ts, or inverseMap.ts.
 * It operates purely on raw 3D triangle mesh geometry (vertex positions + triangle indices),
 * computing discrete area, Meyer et al. (2003) mixed Voronoi areas, angle-defect Gaussian
 * curvature K_disc, cotangent Laplacian mean curvature normal vector H_disc, boundary geodesic
 * turning angles kappa_g, and the intrinsic Gauss-Bonnet sum (valid on both orientable and
 * non-orientable compact 2-manifolds with boundary).
 */

import { DiscreteMeshGeometrySummary } from '../types';

export interface DiscreteVertexFields {
  vertexCount: number;
  isBoundary: Uint8Array;
  mixedArea: Float64Array;
  angleDefectOrTurning: Float64Array;
  gaussianCurvature: Float64Array; // NaN on boundary vertices
  meanCurvatureNormal: Float64Array; // 3 * vertexCount (0 on boundary)
  absMeanCurvature: Float64Array; // NaN on boundary vertices
  summary: DiscreteMeshGeometrySummary;
}

function clampSafe(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/**
 * Numerically stable interior angle at vertex A of triangle (A, B, C) using atan2(||u x v||, u . v).
 */
function triangleAngleAt(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;

  const cxp = uy * vz - uz * vy;
  const cyp = uz * vx - ux * vz;
  const czp = ux * vy - uy * vx;

  const crossNorm = Math.hypot(cxp, cyp, czp);
  const dotVal = ux * vx + uy * vy + uz * vz;
  return Math.atan2(crossNorm, dotVal);
}

/**
 * Computes discrete differential geometry fields purely from raw 3D vertex positions and triangle faces.
 */
export function computeDiscreteMeshGeometry(
  positions: Float64Array,
  faces: Array<[number, number, number]>
): DiscreteVertexFields {
  const vertexCount = Math.floor(positions.length / 3);
  const faceCount = faces.length;

  const isBoundary = new Uint8Array(vertexCount);
  const mixedArea = new Float64Array(vertexCount);
  const angleSum = new Float64Array(vertexCount);
  const angleDefectOrTurning = new Float64Array(vertexCount);
  const gaussianCurvature = new Float64Array(vertexCount);
  const meanCurvatureNormal = new Float64Array(vertexCount * 3);
  const absMeanCurvature = new Float64Array(vertexCount);

  gaussianCurvature.fill(NaN);
  absMeanCurvature.fill(NaN);

  if (vertexCount === 0 || faceCount === 0) {
    return {
      vertexCount,
      isBoundary,
      mixedArea,
      angleDefectOrTurning,
      gaussianCurvature,
      meanCurvatureNormal,
      absMeanCurvature,
      summary: {
        verticesCount: vertexCount,
        interiorVerticesCount: 0,
        boundaryVerticesCount: 0,
        facesCount: faceCount,
        totalDiscreteArea: 0,
        gaussBonnetTotalSum: 0,
        gaussBonnetInteriorSum: 0,
        gaussBonnetBoundarySum: 0,
        gaussBonnetExpected2PiChi: 0,
        gaussBonnetResidual: 0,
        sampledMinDiscreteK: NaN,
        sampledMaxDiscreteK: NaN,
        sampledMinDiscreteAbsH: NaN,
        sampledMaxDiscreteAbsH: NaN,
        interiorDiscreteBendingEnergy: 0,
        isValid: false,
        diagnosticError: 'Empty mesh provided to discrete geometry engine.',
      },
    };
  }

  // Edge incidence tracking (for Euler characteristic, boundary detection, and symmetric cotangent weights)
  interface UndirectedEdge {
    u: number;
    v: number;
    count: number;
    cotSum: number;
  }
  const edges = new Map<string, UndirectedEdge>();

  const addEdgeCot = (p: number, q: number, cotOpposite: number) => {
    const u = p < q ? p : q;
    const v = p < q ? q : p;
    const key = `${u}_${v}`;
    let rec = edges.get(key);
    if (!rec) {
      rec = { u, v, count: 0, cotSum: 0 };
      edges.set(key, rec);
    }
    rec.count += 1;
    rec.cotSum += cotOpposite;
  };

  let totalDiscreteArea = 0;

  for (let f = 0; f < faceCount; f++) {
    const [ia, ib, ic] = faces[f];
    if (
      ia < 0 ||
      ib < 0 ||
      ic < 0 ||
      ia >= vertexCount ||
      ib >= vertexCount ||
      ic >= vertexCount ||
      ia === ib ||
      ib === ic ||
      ic === ia
    ) {
      return {
        vertexCount,
        isBoundary,
        mixedArea,
        angleDefectOrTurning,
        gaussianCurvature,
        meanCurvatureNormal,
        absMeanCurvature,
        summary: {
          verticesCount: vertexCount,
          interiorVerticesCount: 0,
          boundaryVerticesCount: 0,
          facesCount: faceCount,
          totalDiscreteArea: NaN,
          gaussBonnetTotalSum: NaN,
          gaussBonnetInteriorSum: NaN,
          gaussBonnetBoundarySum: NaN,
          gaussBonnetExpected2PiChi: NaN,
          gaussBonnetResidual: NaN,
          sampledMinDiscreteK: NaN,
          sampledMaxDiscreteK: NaN,
          sampledMinDiscreteAbsH: NaN,
          sampledMaxDiscreteAbsH: NaN,
          interiorDiscreteBendingEnergy: NaN,
          isValid: false,
          diagnosticError: `Degenerate or out-of-range face index at triangle ${f}.`,
        },
      };
    }

    const ax = positions[ia * 3];
    const ay = positions[ia * 3 + 1];
    const az = positions[ia * 3 + 2];
    const bx = positions[ib * 3];
    const by = positions[ib * 3 + 1];
    const bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3];
    const cy = positions[ic * 3 + 1];
    const cz = positions[ic * 3 + 2];

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;
    const bcx = cx - bx;
    const bcy = cy - by;
    const bcz = cz - bz;

    const crx = aby * acz - abz * acy;
    const cry = abz * acx - abx * acz;
    const crz = abx * acy - aby * acx;
    const twiceArea = Math.hypot(crx, cry, crz);
    const areaT = 0.5 * twiceArea;

    if (!Number.isFinite(areaT) || areaT <= 1e-24) {
      return {
        vertexCount,
        isBoundary,
        mixedArea,
        angleDefectOrTurning,
        gaussianCurvature,
        meanCurvatureNormal,
        absMeanCurvature,
        summary: {
          verticesCount: vertexCount,
          interiorVerticesCount: 0,
          boundaryVerticesCount: 0,
          facesCount: faceCount,
          totalDiscreteArea: NaN,
          gaussBonnetTotalSum: NaN,
          gaussBonnetInteriorSum: NaN,
          gaussBonnetBoundarySum: NaN,
          gaussBonnetExpected2PiChi: NaN,
          gaussBonnetResidual: NaN,
          sampledMinDiscreteK: NaN,
          sampledMaxDiscreteK: NaN,
          sampledMinDiscreteAbsH: NaN,
          sampledMaxDiscreteAbsH: NaN,
          interiorDiscreteBendingEnergy: NaN,
          isValid: false,
          diagnosticError: `Zero-area or non-finite triangle at face ${f}.`,
        },
      };
    }

    totalDiscreteArea += areaT;

    const angA = triangleAngleAt(ax, ay, az, bx, by, bz, cx, cy, cz);
    const angB = triangleAngleAt(bx, by, bz, cx, cy, cz, ax, ay, az);
    const angC = triangleAngleAt(cx, cy, cz, ax, ay, az, bx, by, bz);

    angleSum[ia] += angA;
    angleSum[ib] += angB;
    angleSum[ic] += angC;

    // Stable cotangents clamped away from tan(0) singularity
    const sinA = Math.max(1e-12, Math.sin(angA));
    const sinB = Math.max(1e-12, Math.sin(angB));
    const sinC = Math.max(1e-12, Math.sin(angC));
    const cotA = clampSafe(Math.cos(angA) / sinA, -1e6, 1e6);
    const cotB = clampSafe(Math.cos(angB) / sinB, -1e6, 1e6);
    const cotC = clampSafe(Math.cos(angC) / sinC, -1e6, 1e6);

    // Opposite edge to A is (B, C), opposite to B is (C, A), opposite to C is (A, B)
    addEdgeCot(ib, ic, cotA);
    addEdgeCot(ic, ia, cotB);
    addEdgeCot(ia, ib, cotC);

    // Meyer et al. (2003) mixed Voronoi / obtuse-triangle area allocation
    const l2AB = abx * abx + aby * aby + abz * abz;
    const l2AC = acx * acx + acy * acy + acz * acz;
    const l2BC = bcx * bcx + bcy * bcy + bcz * bcz;

    const halfPi = Math.PI * 0.5;
    if (angA <= halfPi && angB <= halfPi && angC <= halfPi) {
      mixedArea[ia] += 0.125 * (l2AB * cotC + l2AC * cotB);
      mixedArea[ib] += 0.125 * (l2AB * cotC + l2BC * cotA);
      mixedArea[ic] += 0.125 * (l2AC * cotB + l2BC * cotA);
    } else if (angA > halfPi) {
      mixedArea[ia] += 0.5 * areaT;
      mixedArea[ib] += 0.25 * areaT;
      mixedArea[ic] += 0.25 * areaT;
    } else if (angB > halfPi) {
      mixedArea[ia] += 0.25 * areaT;
      mixedArea[ib] += 0.5 * areaT;
      mixedArea[ic] += 0.25 * areaT;
    } else {
      mixedArea[ia] += 0.25 * areaT;
      mixedArea[ib] += 0.25 * areaT;
      mixedArea[ic] += 0.5 * areaT;
    }
  }

  // Mark boundary vertices and accumulate cotangent Laplacian vector sum_{j} (cot alpha + cot beta)(x_i - x_j)
  const laplacianVec = new Float64Array(vertexCount * 3);
  for (const edge of edges.values()) {
    if (edge.count === 1) {
      isBoundary[edge.u] = 1;
      isBoundary[edge.v] = 1;
    } else if (edge.count > 2) {
      return {
        vertexCount,
        isBoundary,
        mixedArea,
        angleDefectOrTurning,
        gaussianCurvature,
        meanCurvatureNormal,
        absMeanCurvature,
        summary: {
          verticesCount: vertexCount,
          interiorVerticesCount: 0,
          boundaryVerticesCount: 0,
          facesCount: faceCount,
          totalDiscreteArea,
          gaussBonnetTotalSum: NaN,
          gaussBonnetInteriorSum: NaN,
          gaussBonnetBoundarySum: NaN,
          gaussBonnetExpected2PiChi: NaN,
          gaussBonnetResidual: NaN,
          sampledMinDiscreteK: NaN,
          sampledMaxDiscreteK: NaN,
          sampledMinDiscreteAbsH: NaN,
          sampledMaxDiscreteAbsH: NaN,
          interiorDiscreteBendingEnergy: NaN,
          isValid: false,
          diagnosticError: 'Non-manifold edge (degree > 2) in discrete geometry input.',
        },
      };
    }

    // Add symmetric cotangent flux (cot alpha + cot beta) * (x_u - x_v) at interior edges
    // Note: works identically on non-orientable surfaces because cotSum depends only on interior triangle angles.
    const dx = positions[edge.u * 3] - positions[edge.v * 3];
    const dy = positions[edge.u * 3 + 1] - positions[edge.v * 3 + 1];
    const dz = positions[edge.u * 3 + 2] - positions[edge.v * 3 + 2];

    const w = edge.cotSum;
    laplacianVec[edge.u * 3] += w * dx;
    laplacianVec[edge.u * 3 + 1] += w * dy;
    laplacianVec[edge.u * 3 + 2] += w * dz;

    laplacianVec[edge.v * 3] -= w * dx;
    laplacianVec[edge.v * 3 + 1] -= w * dy;
    laplacianVec[edge.v * 3 + 2] -= w * dz;
  }

  let interiorVerticesCount = 0;
  let boundaryVerticesCount = 0;
  let gaussBonnetInteriorSum = 0;
  let gaussBonnetBoundarySum = 0;
  let sampledMinDiscreteK = Infinity;
  let sampledMaxDiscreteK = -Infinity;
  let sampledMinDiscreteAbsH = Infinity;
  let sampledMaxDiscreteAbsH = -Infinity;
  let interiorDiscreteBendingEnergy = 0;

  for (let v = 0; v < vertexCount; v++) {
    const areaV = mixedArea[v];
    if (isBoundary[v] === 1) {
      boundaryVerticesCount++;
      const turning = Math.PI - angleSum[v];
      angleDefectOrTurning[v] = turning;
      gaussBonnetBoundarySum += turning;
      continue;
    }

    interiorVerticesCount++;
    const defect = 2 * Math.PI - angleSum[v];
    angleDefectOrTurning[v] = defect;
    gaussBonnetInteriorSum += defect;

    if (areaV > 1e-24 && Number.isFinite(areaV)) {
      const kDisc = defect / areaV;
      gaussianCurvature[v] = kDisc;

      // H_vec = (1 / (2 * A_mixed)) * sum_j (cot a + cot b)(x_i - x_j) = 2 * H * n
      const invTwoArea = 0.5 / areaV;
      const hx = laplacianVec[v * 3] * invTwoArea;
      const hy = laplacianVec[v * 3 + 1] * invTwoArea;
      const hz = laplacianVec[v * 3 + 2] * invTwoArea;
      meanCurvatureNormal[v * 3] = hx;
      meanCurvatureNormal[v * 3 + 1] = hy;
      meanCurvatureNormal[v * 3 + 2] = hz;

      const absH = 0.5 * Math.hypot(hx, hy, hz);
      absMeanCurvature[v] = absH;

      if (kDisc < sampledMinDiscreteK) sampledMinDiscreteK = kDisc;
      if (kDisc > sampledMaxDiscreteK) sampledMaxDiscreteK = kDisc;
      if (absH < sampledMinDiscreteAbsH) sampledMinDiscreteAbsH = absH;
      if (absH > sampledMaxDiscreteAbsH) sampledMaxDiscreteAbsH = absH;

      // k1^2 + k2^2 = 4 H^2 - 2 K integrated over interior mixed Voronoi cells
      interiorDiscreteBendingEnergy += (4 * absH * absH - 2 * kDisc) * areaV;
    }
  }

  const chiMesh = vertexCount - edges.size + faceCount;
  const gaussBonnetExpected2PiChi = 2 * Math.PI * chiMesh;
  const gaussBonnetTotalSum = gaussBonnetInteriorSum + gaussBonnetBoundarySum;
  const gaussBonnetResidual = Math.abs(gaussBonnetTotalSum - gaussBonnetExpected2PiChi);

  return {
    vertexCount,
    isBoundary,
    mixedArea,
    angleDefectOrTurning,
    gaussianCurvature,
    meanCurvatureNormal,
    absMeanCurvature,
    summary: {
      verticesCount: vertexCount,
      interiorVerticesCount,
      boundaryVerticesCount,
      facesCount: faceCount,
      totalDiscreteArea,
      gaussBonnetTotalSum,
      gaussBonnetInteriorSum,
      gaussBonnetBoundarySum,
      gaussBonnetExpected2PiChi,
      gaussBonnetResidual,
      sampledMinDiscreteK: Number.isFinite(sampledMinDiscreteK) ? sampledMinDiscreteK : NaN,
      sampledMaxDiscreteK: Number.isFinite(sampledMaxDiscreteK) ? sampledMaxDiscreteK : NaN,
      sampledMinDiscreteAbsH: Number.isFinite(sampledMinDiscreteAbsH) ? sampledMinDiscreteAbsH : NaN,
      sampledMaxDiscreteAbsH: Number.isFinite(sampledMaxDiscreteAbsH) ? sampledMaxDiscreteAbsH : NaN,
      interiorDiscreteBendingEnergy,
      isValid: true,
    },
  };
}
