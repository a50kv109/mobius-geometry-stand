/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DynamicSeamGlueTable, SeamOrientationSign, SeamPairRecord } from './types';

export class MobiusSeamGlueTable implements DynamicSeamGlueTable {
  uMax: number;
  vMax: number;
  seamSign: SeamOrientationSign;
  pairs: Map<number, SeamPairRecord>;
  allPairs: SeamPairRecord[];
  private generationCounter: number;

  constructor(uMax = 2 * Math.PI, vMax = 1.0, seamSign: SeamOrientationSign = -1) {
    this.uMax = uMax;
    this.vMax = vMax;
    this.seamSign = seamSign;
    this.pairs = new Map<number, SeamPairRecord>();
    this.allPairs = [];
    this.generationCounter = 0;
  }

  addEdgePair(
    v1: number,
    v2: number,
    u1: number,
    v1Val: number,
    u2: number,
    v2Val: number,
    sign: SeamOrientationSign = this.seamSign,
    generation = this.generationCounter
  ): void {
    const record1: SeamPairRecord = {
      id: `pair::${v1}<->${v2}::g${generation}`,
      sourceVertexIndex: v1,
      targetVertexIndex: v2,
      uVal: u1,
      vVal: v1Val,
      targetUVal: u2,
      targetVVal: v2Val,
      orientationSign: sign,
      isSubdivided: false,
      generation,
    };
    const record2: SeamPairRecord = {
      id: `pair::${v2}<->${v1}::g${generation}`,
      sourceVertexIndex: v2,
      targetVertexIndex: v1,
      uVal: u2,
      vVal: v2Val,
      targetUVal: u1,
      targetVVal: v1Val,
      orientationSign: sign,
      isSubdivided: false,
      generation,
    };

    this.allPairs.push(record1, record2);
    this.pairs.set(v1, record1);
    this.pairs.set(v2, record2);
  }

  lookupSeam(vertexIdx: number): { targetIdx: number; sign: SeamOrientationSign } | null {
    for (const rec of this.allPairs) {
      if (!rec.isSubdivided && rec.sourceVertexIndex === vertexIdx) {
        return {
          targetIdx: rec.targetVertexIndex,
          sign: rec.orientationSign,
        };
      }
    }
    return null;
  }

  /**
   * Returns only active (non-subdivided) seam pair records for current geometric traversals.
   */
  getActivePairs(): SeamPairRecord[] {
    const active: SeamPairRecord[] = [];
    const seenIds = new Set<string>();
    for (const rec of this.allPairs) {
      if (!rec.isSubdivided && !seenIds.has(rec.id)) {
        active.push(rec);
        seenIds.add(rec.id);
      }
    }
    return active;
  }

  /**
   * Returns all historical records (including subdivided parents).
   */
  getHistoricalPairs(): SeamPairRecord[] {
    return [...this.allPairs];
  }

  /**
   * Verifies involution property on active pairs: lookupSeam(lookupSeam(v).targetIdx) must return v.
   */
  verifyInvolution(): boolean {
    const active = this.getActivePairs();
    for (const rec of active) {
      const first = this.lookupSeam(rec.sourceVertexIndex);
      if (!first) return false;
      const second = this.lookupSeam(first.targetIdx);
      if (!second) return false;
      if (second.targetIdx !== rec.sourceVertexIndex) return false;
      if (second.sign !== first.sign) return false;
    }
    return true;
  }

  /**
   * Subdivides an existing seam vertex pair interval (vA, vB) into (vA, vNew) and (vNew, vB)
   * along with their target counterparts (targetA, vNewTarget) and (vNewTarget, targetB).
   */
  subdivideSeamEdge(
    vA: number,
    vB: number,
    vNew: number,
    vNewTarget: number,
    uNew: number,
    vNewVal: number,
    targetUNew: number,
    targetVNewVal: number
  ): void {
    let recA: SeamPairRecord | null = null;
    let recB: SeamPairRecord | null = null;

    for (const rec of this.allPairs) {
      if (!rec.isSubdivided) {
        if (rec.sourceVertexIndex === vA) recA = rec;
        if (rec.sourceVertexIndex === vB) recB = rec;
      }
    }

    if (!recA || !recB) {
      throw new Error(`Cannot find active seam records for vertices ${vA} and ${vB}.`);
    }

    recA.isSubdivided = true;
    recB.isSubdivided = true;

    const targetA = recA.targetVertexIndex;
    const targetB = recB.targetVertexIndex;

    for (const rec of this.allPairs) {
      if (!rec.isSubdivided && (rec.sourceVertexIndex === targetA || rec.sourceVertexIndex === targetB)) {
        rec.isSubdivided = true;
      }
    }

    this.generationCounter++;
    const gen = this.generationCounter;

    // Add sub-edge pairs for both endpoints and the new internal vertex pair across the seam
    this.addEdgePair(vA, targetA, recA.uVal, recA.vVal, recA.targetUVal, recA.targetVVal, this.seamSign, gen);
    this.addEdgePair(vNew, vNewTarget, uNew, vNewVal, targetUNew, targetVNewVal, this.seamSign, gen);
    this.addEdgePair(vB, targetB, recB.uVal, recB.vVal, recB.targetUVal, recB.targetVVal, this.seamSign, gen);
  }
}
