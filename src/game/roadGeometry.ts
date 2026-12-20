import type { RoadSegment } from './cityLayout';
import type { RoundaboutDef } from './roundabouts';

export interface RoadRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface ClippedRoadSegment extends RoadRect {
  axis: 'x' | 'z';
}

export interface NonOverlappingRoadLayout {
  straightSegments: ClippedRoadSegment[];
  intersections: RoadRect[];
}

function subtractIntervals(
  baseMin: number,
  baseMax: number,
  cuts: [number, number][],
  minLen = 0.05
): [number, number][] {
  if (cuts.length === 0) {
    return baseMax - baseMin > minLen ? [[baseMin, baseMax]] : [];
  }

  const sorted = cuts
    .map(([a, b]): [number, number] => [Math.max(baseMin, a), Math.min(baseMax, b)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);

  const result: [number, number][] = [];
  let cursor = baseMin;

  for (let i = 0; i < sorted.length; i++) {
    const [cutStart, cutEnd] = sorted[i];
    if (cutStart - cursor > minLen) {
      result.push([cursor, cutStart]);
    }
    if (cutEnd > cursor) {
      cursor = cutEnd;
    }
  }

  if (baseMax - cursor > minLen) {
    result.push([cursor, baseMax]);
  }

  return result;
}

/**
 * Splits intersecting N-S and E-W roads into mutually disjoint straight road segments
 * and exact non-overlapping intersection patches, while carving clean openings around
 * roundabouts so no two asphalt planes ever overlap in XZ (preventing Z-fighting).
 */
export function buildNonOverlappingRoadLayout(
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  roundaboutApronMargin = 4.4
): NonOverlappingRoadLayout {
  const nsRoads = roads.filter((r) => r.axis === 'z');
  const ewRoads = roads.filter((r) => r.axis === 'x');

  const straightSegments: ClippedRoadSegment[] = [];
  const intersections: RoadRect[] = [];

  // 1. Clipped North-South straight road segments
  for (const ns of nsRoads) {
    const nsMinX = ns.x - ns.w / 2;
    const nsMaxX = ns.x + ns.w / 2;
    const nsMinZ = ns.z - ns.d / 2;
    const nsMaxZ = ns.z + ns.d / 2;

    const cuts: [number, number][] = [];
    for (const ew of ewRoads) {
      const ewMinX = ew.x - ew.w / 2;
      const ewMaxX = ew.x + ew.w / 2;
      if (nsMaxX > ewMinX && nsMinX < ewMaxX) {
        cuts.push([ew.z - ew.d / 2, ew.z + ew.d / 2]);
      }
    }
    for (const rb of roundabouts) {
      const clearR = rb.roadOuterRadius + roundaboutApronMargin;
      if (Math.abs(ns.x - rb.x) < rb.roadOuterRadius + ns.w / 2) {
        cuts.push([rb.z - clearR, rb.z + clearR]);
      }
    }

    for (const [a, b] of subtractIntervals(nsMinZ, nsMaxZ, cuts)) {
      straightSegments.push({
        x: ns.x,
        z: (a + b) / 2,
        w: ns.w,
        d: b - a,
        axis: 'z',
      });
    }
  }

  // 2. Clipped East-West straight road segments
  for (const ew of ewRoads) {
    const ewMinX = ew.x - ew.w / 2;
    const ewMaxX = ew.x + ew.w / 2;
    const ewMinZ = ew.z - ew.d / 2;
    const ewMaxZ = ew.z + ew.d / 2;

    const cuts: [number, number][] = [];
    for (const ns of nsRoads) {
      const nsMinZ = ns.z - ns.d / 2;
      const nsMaxZ = ns.z + ns.d / 2;
      if (ewMaxZ > nsMinZ && ewMinZ < nsMaxZ) {
        cuts.push([ns.x - ns.w / 2, ns.x + ns.w / 2]);
      }
    }
    for (const rb of roundabouts) {
      const clearR = rb.roadOuterRadius + roundaboutApronMargin;
      if (Math.abs(ew.z - rb.z) < rb.roadOuterRadius + ew.d / 2) {
        cuts.push([rb.x - clearR, rb.x + clearR]);
      }
    }

    for (const [a, b] of subtractIntervals(ewMinX, ewMaxX, cuts)) {
      straightSegments.push({
        x: (a + b) / 2,
        z: ew.z,
        w: b - a,
        d: ew.d,
        axis: 'x',
      });
    }
  }

  // 3. Exact intersection rectangles (excluding junctions owned by roundabouts)
  for (const ns of nsRoads) {
    const nsMinX = ns.x - ns.w / 2;
    const nsMaxX = ns.x + ns.w / 2;
    const nsMinZ = ns.z - ns.d / 2;
    const nsMaxZ = ns.z + ns.d / 2;

    for (const ew of ewRoads) {
      const ewMinX = ew.x - ew.w / 2;
      const ewMaxX = ew.x + ew.w / 2;
      const ewMinZ = ew.z - ew.d / 2;
      const ewMaxZ = ew.z + ew.d / 2;

      const x0 = Math.max(nsMinX, ewMinX);
      const x1 = Math.min(nsMaxX, ewMaxX);
      const z0 = Math.max(nsMinZ, ewMinZ);
      const z1 = Math.min(nsMaxZ, ewMaxZ);
      if (x1 - x0 <= 0.05 || z1 - z0 <= 0.05) continue;

      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const insideRoundabout = roundabouts.some(
        (rb) => Math.hypot(cx - rb.x, cz - rb.z) < rb.roadOuterRadius + roundaboutApronMargin
      );
      if (insideRoundabout) continue;

      intersections.push({
        x: cx,
        z: cz,
        w: x1 - x0,
        d: z1 - z0,
      });
    }
  }

  return { straightSegments, intersections };
}
