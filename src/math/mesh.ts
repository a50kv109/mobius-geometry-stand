/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ColorMapMode, MobiusParams } from '../types';
import { computeLocalMetrics, evaluateMobiusPosition } from './mobius';
import {
  buildGlueMapForTopology,
  GlueMap,
} from './topology';
import { createSurfaceTopologySpec } from './topologyMode';

export interface MeshGeometryData {
  vertices: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  paramCoords: Float32Array; // [u, v] pairs per visual vertex for exact raycast barycentric seed
  indices: Uint32Array;
  glueMap: GlueMap;
  curvatureK: Float32Array;
  curvatureAbsH: Float32Array;
  isRegular: boolean;
}

export interface MeshData extends MeshGeometryData {
  colors: Float32Array;
}

/**
 * Pure MESH-01 + GlueMap geometry builder (independent of WebGL/Three.js and color presentation).
 */
export function buildMobiusMeshGeometry(params: MobiusParams): MeshGeometryData {
  const nu = Math.max(16, Math.floor(params.nu));
  const nvRaw = Math.max(4, Math.floor(params.nv));
  const nv = nvRaw % 2 === 0 ? nvRaw : nvRaw + 1;

  const topology = createSurfaceTopologySpec(params.n);
  const glueMap = buildGlueMapForTopology(nu, nv, topology);
  const numVertices = (nu + 1) * (nv + 1);

  const vertices = new Float32Array(numVertices * 3);
  const normals = new Float32Array(numVertices * 3);
  const uvs = new Float32Array(numVertices * 2);
  const paramCoords = new Float32Array(numVertices * 2);
  const curvatureK = new Float32Array(numVertices);
  const curvatureAbsH = new Float32Array(numVertices);

  const numIndices = nu * nv * 6;
  const indices = new Uint32Array(numIndices);

  let vIndex = 0;
  let allRegular = true;

  for (let i = 0; i <= nu; i++) {
    const fracU = i / nu;
    const u = fracU * 2 * Math.PI;

    for (let j = 0; j <= nv; j++) {
      const fracV = j / nv;
      const v = -1 + fracV * 2;

      const metrics = computeLocalMetrics(u, v, params);
      const pos = metrics.pos;

      vertices[vIndex * 3] = pos.x;
      vertices[vIndex * 3 + 1] = pos.y;
      vertices[vIndex * 3 + 2] = pos.z;

      if (metrics.isRegular) {
        normals[vIndex * 3] = metrics.normal.x;
        normals[vIndex * 3 + 1] = metrics.normal.y;
        normals[vIndex * 3 + 2] = metrics.normal.z;
        curvatureK[vIndex] = metrics.K;
        curvatureAbsH[vIndex] = metrics.absH;
      } else {
        allRegular = false;
        normals[vIndex * 3] = 0;
        normals[vIndex * 3 + 1] = 0;
        normals[vIndex * 3 + 2] = 0;
        curvatureK[vIndex] = 0;
        curvatureAbsH[vIndex] = 0;
      }

      uvs[vIndex * 2] = fracU;
      uvs[vIndex * 2 + 1] = fracV;
      paramCoords[vIndex * 2] = u;
      paramCoords[vIndex * 2 + 1] = v;

      vIndex++;
    }
  }

  let indIndex = 0;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const row1 = i * (nv + 1);
      const row2 = (i + 1) * (nv + 1);

      const a = row1 + j;
      const b = row1 + j + 1;
      const c = row2 + j + 1;
      const d = row2 + j;

      indices[indIndex++] = a;
      indices[indIndex++] = b;
      indices[indIndex++] = d;

      indices[indIndex++] = b;
      indices[indIndex++] = c;
      indices[indIndex++] = d;
    }
  }

  return {
    vertices,
    normals,
    uvs,
    paramCoords,
    indices,
    glueMap,
    curvatureK,
    curvatureAbsH,
    isRegular: allRegular,
  };
}

/**
 * Presentation color mapper (VIS-02) separated from geometry generation.
 */
export function applyColorMapToMesh(
  meshGeo: MeshGeometryData,
  colorMode: ColorMapMode
): Float32Array {
  const count = meshGeo.paramCoords.length / 2;
  const colors = new Float32Array(count * 3);

  let minVal = Infinity;
  let maxVal = -Infinity;

  if (colorMode === 'gaussian' || colorMode === 'mean') {
    const src = colorMode === 'gaussian' ? meshGeo.curvatureK : meshGeo.curvatureAbsH;
    for (let i = 0; i < count; i++) {
      const val = src[i];
      if (Number.isFinite(val)) {
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      }
    }
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
      minVal = -1;
      maxVal = 1;
    } else if (Math.abs(maxVal - minVal) < 1e-9) {
      minVal -= 0.5;
      maxVal += 0.5;
    }
  }

  for (let i = 0; i < count; i++) {
    const u = meshGeo.paramCoords[i * 2];
    const v = meshGeo.paramCoords[i * 2 + 1];
    const fracU = u / (2 * Math.PI);

    let r = 0.25;
    let g = 0.6;
    let b = 0.9;

    if (colorMode === 'gaussian' || colorMode === 'mean') {
      const val = colorMode === 'gaussian' ? meshGeo.curvatureK[i] : meshGeo.curvatureAbsH[i];
      const t = Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal)));
      // Cool-to-warm perceptual ramp (deep blue -> cyan -> amber -> crimson)
      r = Math.min(1, Math.max(0, 1.5 * t - 0.1));
      g = Math.min(1, Math.max(0, 1.15 - 2.0 * Math.abs(t - 0.5)));
      b = Math.min(1, Math.max(0, 1.4 * (1 - t)));
    } else if (colorMode === 'u_param') {
      r = fracU;
      g = 0.48;
      b = 1 - fracU;
    } else if (colorMode === 'v_param') {
      const fracV = (v + 1) / 2;
      r = fracV;
      g = 0.35;
      b = 1 - fracV;
    } else if (colorMode === 'wireframe') {
      r = 0.72;
      g = 0.78;
      b = 0.88;
    }

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  return colors;
}

/**
 * Convenience wrapper combining MESH-01 geometry and VIS-02 color buffer.
 */
export function generateMobiusMesh(params: MobiusParams, colorMode: ColorMapMode): MeshData {
  const geo = buildMobiusMeshGeometry(params);
  const colors = applyColorMapToMesh(geo, colorMode);
  return { ...geo, colors };
}

export { evaluateMobiusPosition };
