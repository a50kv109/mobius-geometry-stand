/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  computeDiscreteMeshGeometry,
  type DiscreteVertexFields,
} from '../math/discreteGeometry';
import { evaluateSurfaceMetricsFromFrame } from './surface';
import type { DevelopableIntegrationResult } from './types';

export interface OpenDevelopableMeshData {
  ns: number;
  nt: number;
  vertexCount: number;
  positions64: Float64Array;
  vertices: Float32Array;
  normals: Float32Array;
  paramCoords: Float32Array; // [s, t] pairs per vertex
  faces: Array<[number, number, number]>;
  indices: Uint32Array;
  analyticalK: Float64Array;
  analyticalAbsH: Float64Array;
  onePlusTEtaPrime: Float64Array;
  isRegular: boolean;
  minOnePlusTEtaPrime: number;
  discreteFields: DiscreteVertexFields;
}

/**
 * Builds an OPEN triangulated surface mesh over [0, L] x [-w, w] (strictly NO Mobius seam welding in Stage B1)
 * and evaluates independent discrete mesh geometry via src/math/discreteGeometry.ts.
 */
export function buildOpenDevelopableMesh(
  integration: DevelopableIntegrationResult
): OpenDevelopableMeshData {
  const { params, samples } = integration;
  const ns = params.ns;
  const nt = params.nt;
  const stride = nt + 1;
  const vertexCount = (ns + 1) * stride;

  const positions64 = new Float64Array(vertexCount * 3);
  const vertices = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const paramCoords = new Float32Array(vertexCount * 2);
  const analyticalK = new Float64Array(vertexCount);
  const analyticalAbsH = new Float64Array(vertexCount);
  const onePlusTEtaPrime = new Float64Array(vertexCount);

  let isRegular = true;
  let minOnePlusTEtaPrime = Infinity;

  for (let i = 0; i <= ns; i++) {
    const frame = samples[i];
    for (let j = 0; j <= nt; j++) {
      const fracT = j / nt;
      const tCoord = -params.w + 2 * params.w * fracT;
      const idx = i * stride + j;
      const m = evaluateSurfaceMetricsFromFrame(frame, tCoord);

      positions64[idx * 3] = m.pos.x;
      positions64[idx * 3 + 1] = m.pos.y;
      positions64[idx * 3 + 2] = m.pos.z;

      vertices[idx * 3] = m.pos.x;
      vertices[idx * 3 + 1] = m.pos.y;
      vertices[idx * 3 + 2] = m.pos.z;

      paramCoords[idx * 2] = frame.s;
      paramCoords[idx * 2 + 1] = tCoord;
      onePlusTEtaPrime[idx] = m.onePlusTEtaPrime;

      if (m.onePlusTEtaPrime < minOnePlusTEtaPrime) {
        minOnePlusTEtaPrime = m.onePlusTEtaPrime;
      }

      if (m.isRegular) {
        normals[idx * 3] = m.normal.x;
        normals[idx * 3 + 1] = m.normal.y;
        normals[idx * 3 + 2] = m.normal.z;
        analyticalK[idx] = m.K;
        analyticalAbsH[idx] = m.absH;
      } else {
        isRegular = false;
        normals[idx * 3] = NaN;
        normals[idx * 3 + 1] = NaN;
        normals[idx * 3 + 2] = NaN;
        analyticalK[idx] = NaN;
        analyticalAbsH[idx] = NaN;
      }
    }
  }

  const faces: Array<[number, number, number]> = [];
  const indices = new Uint32Array(ns * nt * 6);
  let ptr = 0;

  for (let i = 0; i < ns; i++) {
    for (let j = 0; j < nt; j++) {
      const row1 = i * stride;
      const row2 = (i + 1) * stride;
      const a = row1 + j;
      const b = row1 + j + 1;
      const c = row2 + j + 1;
      const d = row2 + j;

      // Winding [a, d, b] and [b, d, c] aligns geometric face normals (d-a)x(b-a) ~ x_s x x_t
      // with analytical vertex normals in mesh.normals (= cross(x_s, x_t) / ||cross(x_s, x_t)||).
      faces.push([a, d, b]);
      faces.push([b, d, c]);

      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = c;
    }
  }

  const discreteFields = computeDiscreteMeshGeometry(positions64, faces);

  return {
    ns,
    nt,
    vertexCount,
    positions64,
    vertices,
    normals,
    paramCoords,
    faces,
    indices,
    analyticalK,
    analyticalAbsH,
    onePlusTEtaPrime,
    isRegular,
    minOnePlusTEtaPrime,
    discreteFields,
  };
}
