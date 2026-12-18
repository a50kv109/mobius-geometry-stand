/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MeshValidationStatus,
  MobiusParams,
  TopologyConformanceStatus,
  TopologySignature,
} from '../types';
import {
  SurfaceTopologyMode,
  SurfaceTopologySpec,
} from './topologyMode';

export type SeamTopologyKind = 'mobius' | 'cylinder';

export interface GlueMap {
  nu: number;
  nv: number;
  kind: SeamTopologyKind;
  /** Mathematical surface class. Control cylinder remains distinct from orientable annulus. */
  surfaceTopologyMode: SurfaceTopologyMode | 'control-cylinder';
  /** Invariant SemanticId of the topological quotient surface (independent of nu/nv) */
  surfaceSemanticId: string;
  visualVertexCount: number;
  canonicalVertexCount: number;
  /** Maps visual vertex index [0..(nu+1)*(nv+1)-1] -> canonical vertex index [0..nu*(nv+1)-1] */
  visualToCanonical: Int32Array;
  /** Resolution-dependent MeshVertexId per quotient vertex (NOT a geometric SemanticId) */
  meshVertexIds: string[];
  /** Seam correspondence pairs: (i=nu, j) -> (i=0, jMapped) */
  seamPairs: Array<{ seamVisualIndex: number; targetVisualIndex: number; canonicalIndex: number; j: number; jMapped: number }>;
}

export interface QuotientMesh {
  glueMap: GlueMap;
  vertexCount: number;
  faces: Array<[number, number, number]>;
}

/**
 * Validates discrete grid parameters according to Phase 2.3 Errata 2.
 */
export function validateGridParams(params: MobiusParams): {
  status: MeshValidationStatus;
  errors: string[];
} {
  const errors: string[] = [];
  if (!Number.isInteger(params.nu) || params.nu < 16) {
    errors.push('Grid resolution nu must be an integer >= 16.');
  }
  if (!Number.isInteger(params.nv) || params.nv < 4 || params.nv % 2 !== 0) {
    errors.push('Grid resolution nv must be an even integer >= 4.');
  }
  return {
    status: errors.length === 0 ? 'OK' : 'INVALID_GRID_PARAMS',
    errors,
  };
}

/**
 * Builds GlueMap identifying (nu, j) ~ (0, nv - j) for Möbius strip (or (0, j) for control cylinder).
 */
export function buildGlueMap(nu: number, nv: number, kind: SeamTopologyKind = 'mobius'): GlueMap {
  const stride = nv + 1;
  const visualVertexCount = (nu + 1) * stride;
  const canonicalVertexCount = nu * stride;
  const visualToCanonical = new Int32Array(visualVertexCount);
  const seamPairs: GlueMap['seamPairs'] = [];

  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const visIdx = i * stride + j;
      if (i < nu) {
        visualToCanonical[visIdx] = visIdx;
      } else {
        const jMapped = kind === 'mobius' ? nv - j : j;
        const targetVisIdx = jMapped; // i = 0 -> 0 * stride + jMapped
        visualToCanonical[visIdx] = targetVisIdx;
        seamPairs.push({
          seamVisualIndex: visIdx,
          targetVisualIndex: targetVisIdx,
          canonicalIndex: targetVisIdx,
          j,
          jMapped,
        });
      }
    }
  }

  const meshVertexIds: string[] = new Array(canonicalVertexCount);
  for (let cIdx = 0; cIdx < canonicalVertexCount; cIdx++) {
    const i = Math.floor(cIdx / stride);
    const j = cIdx % stride;
    meshVertexIds[cIdx] = `mesh-vertex::${kind}::nu${nu}-nv${nv}::u${i}_v${j}`;
  }

  return {
    nu,
    nv,
    kind,
    surfaceTopologyMode: kind === 'mobius' ? 'mobius' : 'control-cylinder',
    surfaceSemanticId:
      kind === 'mobius'
        ? 'mobius-stand::surface::classical-mobius-n1'
        : 'mobius-stand::surface::control-cylinder',
    visualVertexCount,
    canonicalVertexCount,
    visualToCanonical,
    meshVertexIds,
    seamPairs,
  };
}

/**
 * Builds a GlueMap from the shared SurfaceTopologySpec.
 */
export function buildGlueMapForTopology(
  nu: number,
  nv: number,
  topology: SurfaceTopologySpec
): GlueMap {
  const glueMap = buildGlueMap(nu, nv, topology.combinatorialKind);
  const stride = nv + 1;
  const meshVertexIds = glueMap.meshVertexIds.map((_, cIdx) => {
    const i = Math.floor(cIdx / stride);
    const j = cIdx % stride;
    return `mesh-vertex::${topology.mode}::nu${nu}-nv${nv}::u${i}_v${j}`;
  });

  return {
    ...glueMap,
    surfaceTopologyMode: topology.mode,
    surfaceSemanticId: topology.semanticId,
    meshVertexIds,
  };
}

/**
 * Builds the canonical quotient simplicial complex (vertices + triangles) via GlueMap.
 */
export function buildQuotientMesh(nu: number, nv: number, kind: SeamTopologyKind = 'mobius'): QuotientMesh {
  const glueMap = buildGlueMap(nu, nv, kind);
  return buildQuotientMeshFromGlueMap(glueMap);
}

/**
 * Builds a quotient mesh from the shared SurfaceTopologySpec.
 */
export function buildQuotientMeshForTopology(
  nu: number,
  nv: number,
  topology: SurfaceTopologySpec
): QuotientMesh {
  const glueMap = buildGlueMapForTopology(nu, nv, topology);
  return buildQuotientMeshFromGlueMap(glueMap);
}

function buildQuotientMeshFromGlueMap(glueMap: GlueMap): QuotientMesh {
  const { nu, nv } = glueMap;
  const stride = nv + 1;
  const faces: Array<[number, number, number]> = [];

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const row1 = i * stride;
      const row2 = (i + 1) * stride;

      const a = glueMap.visualToCanonical[row1 + j];
      const b = glueMap.visualToCanonical[row1 + j + 1];
      const c = glueMap.visualToCanonical[row2 + j + 1];
      const d = glueMap.visualToCanonical[row2 + j];

      faces.push([a, b, d]);
      faces.push([b, c, d]);
    }
  }

  return {
    glueMap,
    vertexCount: glueMap.canonicalVertexCount,
    faces,
  };
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

/**
 * MESH-03 Basic Topological Inspector (Phase 2.3 Errata 3 & 4):
 * Checks 2-manifold conditions (edge degrees, local vertex stars & links, boundary consistency),
 * computes c, chi, beta1, b (boundary components), and omega (non-orientability via signed dual graph BFS).
 */
export function inspectMeshTopology(
  vertexCount: number,
  faces: Array<[number, number, number]>
): {
  meshValidation: MeshValidationStatus;
  topologyConformance: TopologyConformanceStatus;
  signature: TopologySignature;
  errors: string[];
} {
  const errors: string[] = [];
  const faceCount = faces.length;

  // Incident faces per vertex
  const vertexFaces: number[][] = Array.from({ length: vertexCount }, () => []);

  interface EdgeRecord {
    u: number;
    v: number;
    // list of { faceIndex, forward: true if directed edge in face is u -> v (u < v) }
    incidences: Array<{ faceIdx: number; forward: boolean }>;
  }
  const edgesMap = new Map<string, EdgeRecord>();

  for (let fIdx = 0; fIdx < faceCount; fIdx++) {
    const [a, b, c] = faces[fIdx];
    if (a === b || b === c || c === a || a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
      errors.push('NON_MANIFOLD_DEGENERATE_FACE');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount: 0,
          isManifold: false,
          errorCode: 'NON_MANIFOLD_DEGENERATE_FACE',
        },
        errors,
      };
    }

    vertexFaces[a].push(fIdx);
    vertexFaces[b].push(fIdx);
    vertexFaces[c].push(fIdx);

    const dirEdges: Array<[number, number]> = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [p, q] of dirEdges) {
      const u = Math.min(p, q);
      const v = Math.max(p, q);
      const key = `${u}_${v}`;
      let rec = edgesMap.get(key);
      if (!rec) {
        rec = { u, v, incidences: [] };
        edgesMap.set(key, rec);
      }
      rec.incidences.push({ faceIdx: fIdx, forward: p === u });
    }
  }

  // Check edge degrees: deg_F(e) must be 1 or 2
  const boundaryAdj = new Map<number, number[]>();
  const boundaryVerticesFromEdges = new Set<number>();
  let boundaryEdgesCount = 0;

  for (const rec of edgesMap.values()) {
    if (rec.incidences.length > 2) {
      errors.push('NON_MANIFOLD_EDGE');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount,
          isManifold: false,
          errorCode: 'NON_MANIFOLD_EDGE',
        },
        errors,
      };
    }
    if (rec.incidences.length === 1) {
      boundaryEdgesCount++;
      boundaryVerticesFromEdges.add(rec.u);
      boundaryVerticesFromEdges.add(rec.v);
      if (!boundaryAdj.has(rec.u)) boundaryAdj.set(rec.u, []);
      if (!boundaryAdj.has(rec.v)) boundaryAdj.set(rec.v, []);
      boundaryAdj.get(rec.u)!.push(rec.v);
      boundaryAdj.get(rec.v)!.push(rec.u);
    }
  }

  // Errata 4: Local vertex star & 1D link Lk(v) check for all vertices
  const boundaryVerticesFromLinks = new Set<number>();
  for (let v = 0; v < vertexCount; v++) {
    const incFaces = vertexFaces[v];
    if (incFaces.length === 0) {
      errors.push('NON_MANIFOLD_ISOLATED_VERTEX');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount,
          isManifold: false,
          errorCode: 'NON_MANIFOLD_ISOLATED_VERTEX',
        },
        errors,
      };
    }

    // Build Lk(v): vertices are neighbors of v; edges are opposite edges in triangles of F(v)
    const linkAdj = new Map<number, number[]>();
    let linkEdgesCount = 0;

    for (const fIdx of incFaces) {
      const tri = faces[fIdx];
      const others = tri.filter((x) => x !== v);
      if (others.length !== 2) {
        errors.push('NON_MANIFOLD_DEGENERATE_FACE');
        return {
          meshValidation: 'NON_MANIFOLD_TOPOLOGY',
          topologyConformance: 'NON_CONFORMING',
          signature: {
            c: 0,
            chi: 0,
            beta1: null,
            beta1Status: 'PENDING',
            b: 0,
            omega: 0,
            verticesCount: vertexCount,
            edgesCount: edgesMap.size,
            facesCount: faceCount,
            boundaryEdgesCount,
            isManifold: false,
            errorCode: 'NON_MANIFOLD_DEGENERATE_FACE',
          },
          errors,
        };
      }
      const [x, y] = others;
      if (!linkAdj.has(x)) linkAdj.set(x, []);
      if (!linkAdj.has(y)) linkAdj.set(y, []);
      linkAdj.get(x)!.push(y);
      linkAdj.get(y)!.push(x);
      linkEdgesCount++;
    }

    // Step 3a: degrees in Lk(v) <= 2
    let endVerticesCount = 0;
    for (const neighbors of linkAdj.values()) {
      if (neighbors.length > 2) {
        errors.push('NON_MANIFOLD_EDGE');
        return {
          meshValidation: 'NON_MANIFOLD_TOPOLOGY',
          topologyConformance: 'NON_CONFORMING',
          signature: {
            c: 0,
            chi: 0,
            beta1: null,
            beta1Status: 'PENDING',
            b: 0,
            omega: 0,
            verticesCount: vertexCount,
            edgesCount: edgesMap.size,
            facesCount: faceCount,
            boundaryEdgesCount,
            isManifold: false,
            errorCode: 'NON_MANIFOLD_EDGE',
          },
          errors,
        };
      }
      if (neighbors.length === 1) {
        endVerticesCount++;
      }
    }

    // Step 3b: connectivity of Lk(v) (detect pinched / butterfly vertices)
    const startNode = linkAdj.keys().next().value as number;
    const visitedLink = new Set<number>([startNode]);
    const queue = [startNode];
    let visitedHalfEdges = 0;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const nbrs = linkAdj.get(cur) || [];
      visitedHalfEdges += nbrs.length;
      for (const nxt of nbrs) {
        if (!visitedLink.has(nxt)) {
          visitedLink.add(nxt);
          queue.push(nxt);
        }
      }
    }
    if (visitedLink.size !== linkAdj.size || visitedHalfEdges / 2 !== linkEdgesCount) {
      errors.push('NON_MANIFOLD_PINCHED_VERTEX');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount,
          isManifold: false,
          errorCode: 'NON_MANIFOLD_PINCHED_VERTEX',
        },
        errors,
      };
    }

    // Step 3c: Cycle (N_end === 0) vs Path (N_end === 2)
    if (endVerticesCount === 2) {
      boundaryVerticesFromLinks.add(v);
    } else if (endVerticesCount !== 0) {
      errors.push('NON_MANIFOLD_LINK');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount,
          isManifold: false,
          errorCode: 'NON_MANIFOLD_LINK',
        },
        errors,
      };
    }
  }

  // Step 4: Boundary consistency
  if (boundaryVerticesFromLinks.size !== boundaryVerticesFromEdges.size) {
    errors.push('TOPOLOGY_BOUNDARY_MISMATCH');
    return {
      meshValidation: 'NON_MANIFOLD_TOPOLOGY',
      topologyConformance: 'NON_CONFORMING',
      signature: {
        c: 0,
        chi: 0,
        beta1: null,
        beta1Status: 'PENDING',
        b: 0,
        omega: 0,
        verticesCount: vertexCount,
        edgesCount: edgesMap.size,
        facesCount: faceCount,
        boundaryEdgesCount,
        isManifold: false,
        errorCode: 'TOPOLOGY_BOUNDARY_MISMATCH',
      },
      errors,
    };
  }
  for (const bv of boundaryVerticesFromLinks) {
    if (!boundaryVerticesFromEdges.has(bv)) {
      errors.push('TOPOLOGY_BOUNDARY_MISMATCH');
      return {
        meshValidation: 'NON_MANIFOLD_TOPOLOGY',
        topologyConformance: 'NON_CONFORMING',
        signature: {
          c: 0,
          chi: 0,
          beta1: null,
          beta1Status: 'PENDING',
          b: 0,
          omega: 0,
          verticesCount: vertexCount,
          edgesCount: edgesMap.size,
          facesCount: faceCount,
          boundaryEdgesCount,
          isManifold: false,
          errorCode: 'TOPOLOGY_BOUNDARY_MISMATCH',
        },
        errors,
      };
    }
  }

  // Count boundary components b (number of simple closed cycles in boundary subgraph)
  let b = 0;
  const visitedBoundary = new Set<number>();
  for (const startV of boundaryAdj.keys()) {
    if (visitedBoundary.has(startV)) continue;
    b++;
    const stack = [startV];
    visitedBoundary.add(startV);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const nxt of boundaryAdj.get(cur) || []) {
        if (!visitedBoundary.has(nxt)) {
          visitedBoundary.add(nxt);
          stack.push(nxt);
        }
      }
    }
  }

  // Connected components c and orientability omega via signed dual graph BFS (G*, tau)
  const dualAdj: Array<Array<{ neighbor: number; tau: 1 | -1 }>> = Array.from({ length: faceCount }, () => []);
  for (const rec of edgesMap.values()) {
    if (rec.incidences.length === 2) {
      const [i0, i1] = rec.incidences;
      // Consistent orientation iff shared edge is traversed in opposite directions
      const tau: 1 | -1 = i0.forward !== i1.forward ? 1 : -1;
      dualAdj[i0.faceIdx].push({ neighbor: i1.faceIdx, tau });
      dualAdj[i1.faceIdx].push({ neighbor: i0.faceIdx, tau });
    }
  }

  let c = 0;
  let omega: 0 | 1 = 0;
  const sigma = new Int8Array(faceCount); // 0 = unvisited, +1 or -1

  for (let fStart = 0; fStart < faceCount; fStart++) {
    if (sigma[fStart] !== 0) continue;
    c++;
    sigma[fStart] = 1;
    const queue = [fStart];
    let qHead = 0;

    while (qHead < queue.length) {
      const p = queue[qHead++];
      for (const edge of dualAdj[p]) {
        const q = edge.neighbor;
        const expectedSigma = (sigma[p] * edge.tau) as 1 | -1;
        if (sigma[q] === 0) {
          sigma[q] = expectedSigma;
          queue.push(q);
        } else if (sigma[q] !== expectedSigma) {
          omega = 1;
        }
      }
    }
  }

  const edgesCount = edgesMap.size;
  const chi = vertexCount - edgesCount + faceCount;

  if (b === 0) {
    errors.push('CLOSED_SURFACE_UNEXPECTED');
    const closedBeta1 = c === 1 ? 2 - chi : null;
    return {
      meshValidation: 'NON_MANIFOLD_TOPOLOGY',
      topologyConformance: 'NON_CONFORMING',
      signature: {
        c,
        chi,
        beta1: closedBeta1,
        beta1Status: c === 1 ? 'COMPUTED' : 'PENDING',
        beta1Note:
          c === 1
            ? 'Closed connected 2-manifold: beta1 = 2 - chi.'
            : 'Disconnected closed complex (c != 1): beta1 is PENDING.',
        b: 0,
        omega,
        verticesCount: vertexCount,
        edgesCount,
        facesCount: faceCount,
        boundaryEdgesCount,
        isManifold: true,
        errorCode: 'CLOSED_SURFACE_UNEXPECTED',
      },
      errors,
    };
  }

  // MESH-03 Basic scope: beta1 = 1 - chi holds ONLY for connected compact surfaces with non-empty boundary (c === 1, b >= 1)
  if (c !== 1) {
    errors.push('DISCONNECTED_COMPLEX_BETA1_PENDING');
    return {
      meshValidation: 'OK',
      topologyConformance: 'NON_CONFORMING',
      signature: {
        c,
        chi,
        beta1: null,
        beta1Status: 'PENDING',
        beta1Note: `Disconnected complex (c = ${c}): beta1 = 1 - chi applies strictly to connected surfaces (c = 1).`,
        b,
        omega,
        verticesCount: vertexCount,
        edgesCount,
        facesCount: faceCount,
        boundaryEdgesCount,
        isManifold: true,
        errorCode: 'DISCONNECTED_COMPLEX_BETA1_PENDING',
      },
      errors,
    };
  }

  const beta1 = 1 - chi;

  let topologyConformance: TopologyConformanceStatus = 'NON_CONFORMING';
  if (c === 1 && chi === 0 && beta1 === 1 && b === 1 && omega === 1) {
    topologyConformance = 'CONFORMS_MOBIUS';
  } else if (c === 1 && chi === 0 && beta1 === 1 && b === 2 && omega === 0) {
    topologyConformance = 'CYLINDER_TOPOLOGY';
  }

  return {
    meshValidation: 'OK',
    topologyConformance,
    signature: {
      c,
      chi,
      beta1,
      beta1Status: 'COMPUTED',
      b,
      omega,
      verticesCount: vertexCount,
      edgesCount,
      facesCount: faceCount,
      boundaryEdgesCount,
      isManifold: true,
    },
    errors,
  };
}
