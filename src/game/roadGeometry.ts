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

export interface CrosswalkSpot {
  x: number;
  z: number;
  w: number;
  d: number;
  axis: 'x' | 'z';
}

export interface StopLineSpot {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface SidewalkStrip {
  x: number;
  z: number;
  w: number;
  d: number;
  axis: 'x' | 'z';
}

export interface NonOverlappingRoadLayout {
  straightSegments: ClippedRoadSegment[];
  intersections: RoadRect[];
}

export interface StreetMarkingLayout {
  crosswalks: CrosswalkSpot[];
  stopLines: StopLineSpot[];
}

export interface SidewalkLayout {
  /** Slightly raised concrete sidewalk slabs along every road block face */
  slabs: SidewalkStrip[];
  /** Raised granite curb lips flanking roads (broken cleanly at intersections, crosswalks & roundabouts) */
  curbs: SidewalkStrip[];
  /** Dropped/ramped curb strips positioned smoothly at crosswalk mouths */
  curbRamps: SidewalkStrip[];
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

function mergeIntervals(ranges: [number, number][]): [number, number][] {
  if (ranges.length === 0) return [];
  const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [sorted[0].slice() as [number, number]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur[0] <= last[1]) {
      last[1] = Math.max(last[1], cur[1]);
    } else {
      out.push([cur[0], cur[1]]);
    }
  }
  return out;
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

/**
 * Generates clean zebra crosswalks and crisp right-hand stop lines at every major
 * non-roundabout intersection across all 8 districts.
 */
export function buildStreetMarkingLayout(
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  roundaboutApronMargin = 4.4
): StreetMarkingLayout {
  const nsRoads = roads.filter((r) => r.axis === 'z');
  const ewRoads = roads.filter((r) => r.axis === 'x');
  const crosswalks: CrosswalkSpot[] = [];
  const stopLines: StopLineSpot[] = [];

  const cwDepth = 2.6;
  const cwOffset = 1.65;
  const stopOffset = 3.55;

  for (const ns of nsRoads) {
    for (const ew of ewRoads) {
      const cx = ns.x;
      const cz = ew.z;
      const isRoundabout = roundabouts.some(
        (rb) => Math.hypot(cx - rb.x, cz - rb.z) < rb.roadOuterRadius + roundaboutApronMargin + 2
      );
      if (isRoundabout) continue;

      // Place full 4-way crosswalks & stop lines on primary boulevards & district borders,
      // and crosswalks on key secondary intersections so the whole city feels alive & legible.
      const isMajor =
        ns.w >= 10 || ew.d >= 10 || Math.abs(ew.z) === 46 || Math.abs(ew.z) === 168;
      if (!isMajor) continue;

      const halfNsW = ns.w / 2;
      const halfEwD = ew.d / 2;

      // West & East arms (pedestrians cross N-S across the E-W street)
      for (const side of [-1, 1]) {
        const cwX = cx + side * (halfNsW + cwOffset);
        if (cwX - cwDepth / 2 > ew.x - ew.w / 2 + 1 && cwX + cwDepth / 2 < ew.x + ew.w / 2 - 1) {
          crosswalks.push({ x: cwX, z: cz, w: cwDepth, d: Math.max(4, ew.d - 0.6), axis: 'x' });
          // Right-hand incoming lane stop line
          const laneZ = cz + (side < 0 ? halfEwD * 0.48 : -halfEwD * 0.48);
          stopLines.push({ x: cx + side * (halfNsW + stopOffset), z: laneZ, w: 0.42, d: halfEwD * 0.86 });
        }
      }

      // North & South arms (pedestrians cross E-W across the N-S street)
      for (const side of [-1, 1]) {
        const cwZ = cz + side * (halfEwD + cwOffset);
        if (cwZ - cwDepth / 2 > ns.z - ns.d / 2 + 1 && cwZ + cwDepth / 2 < ns.z + ns.d / 2 - 1) {
          crosswalks.push({ x: cx, z: cwZ, w: Math.max(4, ns.w - 0.6), d: cwDepth, axis: 'z' });
          const laneX = cx + (side < 0 ? -halfNsW * 0.48 : halfNsW * 0.48);
          stopLines.push({ x: laneX, z: cz + side * (halfEwD + stopOffset), w: halfNsW * 0.86, d: 0.42 });
        }
      }
    }
  }

  return { crosswalks, stopLines };
}

/**
 * Generates raised concrete sidewalks, granite curbs, and dropped crosswalk curb ramps
 * along BOTH sides of every N-S and E-W road segment on the map, never overlapping asphalt
 * or roundabouts.
 */
export function buildRaisedSidewalkLayout(
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  roundaboutApronMargin = 4.4
): SidewalkLayout {
  const nsRoads = roads.filter((r) => r.axis === 'z');
  const ewRoads = roads.filter((r) => r.axis === 'x');

  const slabs: SidewalkStrip[] = [];
  const curbs: SidewalkStrip[] = [];
  const curbRamps: SidewalkStrip[] = [];

  const sidewalkWidth = 3.2;
  const curbThickness = 0.36;

  // Helper to compute intervals clear of crossing roads and roundabouts
  const makeClearIntervals = (
    fixedCoord: number,
    minAlong: number,
    maxAlong: number,
    crossRoads: RoadSegment[],
    axis: 'x' | 'z',
    extraCrossMargin: number
  ): [number, number][] => {
    const blocked: [number, number][] = [];
    for (const cr of crossRoads) {
      const center = axis === 'x' ? cr.x : cr.z;
      const halfSpan = (axis === 'x' ? cr.w : cr.d) / 2;
      blocked.push([center - halfSpan - extraCrossMargin, center + halfSpan + extraCrossMargin]);
    }
    for (const rb of roundabouts) {
      const rbCross = axis === 'x' ? rb.z : rb.x;
      const rbAlong = axis === 'x' ? rb.x : rb.z;
      const clearR = rb.curbOuterRadius + 0.3;
      if (Math.abs(fixedCoord - rbCross) < clearR + sidewalkWidth * 0.65) {
        const dy = Math.abs(fixedCoord - rbCross);
        const reach =
          dy < clearR
            ? Math.sqrt(Math.max(0, clearR * clearR - dy * dy)) + 0.8
            : rb.roadOuterRadius + 0.5;
        const maxCut = Math.max(reach, Math.abs(fixedCoord - rbCross) < 6.0 ? rb.roadOuterRadius + roundaboutApronMargin - 0.1 : 0);
        if (maxCut > 0) {
          blocked.push([rbAlong - maxCut, rbAlong + maxCut]);
        }
      }
    }
    return subtractIntervals(minAlong, maxAlong, mergeIntervals(blocked), 0.75);
  };

  // 1. East-West road sidewalks & curbs (both North and South edges)
  for (const ew of ewRoads) {
    const halfD = ew.d / 2;
    const minX = ew.x - ew.w / 2;
    const maxX = ew.x + ew.w / 2;

    for (const side of [-1, 1]) {
      const curbZ = ew.z + side * (halfD + curbThickness / 2);
      const slabZ = ew.z + side * (halfD + curbThickness + (sidewalkWidth - curbThickness) / 2);
      const slabW = sidewalkWidth - curbThickness;

      // Sidewalk slab runs up to the perpendicular road curb edge (0.15m gap for zero overlap)
      const slabIntervals = makeClearIntervals(slabZ, minX, maxX, nsRoads, 'x', 0.15);
      for (const [a, b] of slabIntervals) {
        slabs.push({
          x: (a + b) / 2,
          z: slabZ,
          w: b - a,
          d: slabW,
          axis: 'x',
        });
      }

      // Curb drops cleanly around crosswalk mouths (+2.95m at major junctions, +0.25m at minor)
      const curbBlockedEw: [number, number][] = [];
      for (const ns of nsRoads) {
        const isRb = roundabouts.some((rb) => Math.hypot(ns.x - rb.x, ew.z - rb.z) < rb.roadOuterRadius + roundaboutApronMargin);
        const isMajor = ns.w >= 10 || ew.d >= 10 || Math.abs(ew.z) === 46 || Math.abs(ew.z) === 168;
        const margin = !isRb && isMajor ? 2.95 : 0.25;
        curbBlockedEw.push([ns.x - ns.w / 2 - margin, ns.x + ns.w / 2 + margin]);
      }
      for (const rb of roundabouts) {
        const clearR = rb.curbOuterRadius + 0.3;
        if (Math.abs(curbZ - rb.z) < clearR + sidewalkWidth * 0.65) {
          const dy = Math.abs(curbZ - rb.z);
          const reach =
            dy < clearR
              ? Math.sqrt(Math.max(0, clearR * clearR - dy * dy)) + 0.8
              : rb.roadOuterRadius + 0.5;
          const maxCut = Math.max(reach, Math.abs(curbZ - rb.z) < 6.0 ? rb.roadOuterRadius + roundaboutApronMargin - 0.1 : 0);
          if (maxCut > 0) curbBlockedEw.push([rb.x - maxCut, rb.x + maxCut]);
        }
      }
      for (const [a, b] of subtractIntervals(minX, maxX, mergeIntervals(curbBlockedEw), 0.75)) {
        curbs.push({
          x: (a + b) / 2,
          z: curbZ,
          w: b - a,
          d: curbThickness,
          axis: 'x',
        });
      }

      // Dropped curb ramps filling the crosswalk mouth openings on major intersections
      for (const ns of nsRoads) {
        const isRb = roundabouts.some((rb) => Math.hypot(ns.x - rb.x, ew.z - rb.z) < rb.roadOuterRadius + roundaboutApronMargin);
        const isMajor = ns.w >= 10 || ew.d >= 10 || Math.abs(ew.z) === 46 || Math.abs(ew.z) === 168;
        if (isRb || !isMajor) continue;
        const rampCenterOffset = ns.w / 2 + 1.6;
        if (ns.x - rampCenterOffset - 1.2 > minX + 0.5 && ns.x + rampCenterOffset + 1.2 < maxX - 0.5) {
          for (const endSide of [-1, 1]) {
            curbRamps.push({
              x: ns.x + endSide * rampCenterOffset,
              z: curbZ,
              w: 2.55,
              d: curbThickness + 0.08,
              axis: 'x',
            });
          }
        }
      }
    }
  }

  // 2. North-South road sidewalks & curbs (both West and East edges, clipped against E-W sidewalk bands)
  for (const ns of nsRoads) {
    const halfW = ns.w / 2;
    const minZ = ns.z - ns.d / 2;
    const maxZ = ns.z + ns.d / 2;

    for (const side of [-1, 1]) {
      const curbX = ns.x + side * (halfW + curbThickness / 2);
      const slabX = ns.x + side * (halfW + curbThickness + (sidewalkWidth - curbThickness) / 2);
      const slabW = sidewalkWidth - curbThickness;

      // Clip N-S slabs at E-W sidewalk outer edge so corner rectangles never overlap (zero Z-fighting!)
      const slabIntervals = makeClearIntervals(slabX, minZ, maxZ, ewRoads, 'z', sidewalkWidth + 0.05);
      for (const [a, b] of slabIntervals) {
        slabs.push({
          x: slabX,
          z: (a + b) / 2,
          w: slabW,
          d: b - a,
          axis: 'z',
        });
      }

      // Curbs run along N-S road edge cleanly between E-W roads (dropped at major crosswalks)
      const curbBlockedNs: [number, number][] = [];
      for (const ew of ewRoads) {
        const isRb = roundabouts.some((rb) => Math.hypot(ns.x - rb.x, ew.z - rb.z) < rb.roadOuterRadius + roundaboutApronMargin);
        const isMajor = ns.w >= 10 || ew.d >= 10 || Math.abs(ew.z) === 46 || Math.abs(ew.z) === 168;
        const margin = !isRb && isMajor ? 2.95 : 0.25;
        curbBlockedNs.push([ew.z - ew.d / 2 - margin, ew.z + ew.d / 2 + margin]);
      }
      for (const rb of roundabouts) {
        const clearR = rb.curbOuterRadius + 0.3;
        if (Math.abs(curbX - rb.x) < clearR + sidewalkWidth * 0.65) {
          const dx = Math.abs(curbX - rb.x);
          const reach =
            dx < clearR
              ? Math.sqrt(Math.max(0, clearR * clearR - dx * dx)) + 0.8
              : rb.roadOuterRadius + 0.5;
          const maxCut = Math.max(reach, Math.abs(curbX - rb.x) < 6.0 ? rb.roadOuterRadius + roundaboutApronMargin - 0.1 : 0);
          if (maxCut > 0) curbBlockedNs.push([rb.z - maxCut, rb.z + maxCut]);
        }
      }
      for (const [a, b] of subtractIntervals(minZ, maxZ, mergeIntervals(curbBlockedNs), 0.75)) {
        curbs.push({
          x: curbX,
          z: (a + b) / 2,
          w: curbThickness,
          d: b - a,
          axis: 'z',
        });
      }

      for (const ew of ewRoads) {
        const isRb = roundabouts.some((rb) => Math.hypot(ns.x - rb.x, ew.z - rb.z) < rb.roadOuterRadius + roundaboutApronMargin);
        const isMajor = ns.w >= 10 || ew.d >= 10 || Math.abs(ew.z) === 46 || Math.abs(ew.z) === 168;
        if (isRb || !isMajor) continue;
        const rampCenterOffset = ew.d / 2 + 1.6;
        if (ew.z - rampCenterOffset - 1.2 > minZ + 0.5 && ew.z + rampCenterOffset + 1.2 < maxZ - 0.5) {
          for (const endSide of [-1, 1]) {
            curbRamps.push({
              x: curbX,
              z: ew.z + endSide * rampCenterOffset,
              w: curbThickness + 0.08,
              d: 2.55,
              axis: 'z',
            });
          }
        }
      }
    }
  }

  return { slabs, curbs, curbRamps };
}
