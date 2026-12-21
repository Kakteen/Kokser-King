import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BUILDINGS,
  BUILDING_COLLIDERS,
  CAMERA_OBSTACLE_BOXES,
  CARTEL_PATROL_ROUTES,
  POLICE_PATROL_ROUTES,
  ROADS,
} from './cityLayout.ts';
import { ROUNDABOUTS } from './roundabouts.ts';
import { WORLD_SHOPS } from './shopsData.ts';
import {
  buildNonOverlappingRoadLayout,
  buildRaisedSidewalkLayout,
  buildStreetMarkingLayout,
  type RoadRect,
} from './roadGeometry.ts';

function rectsOverlap(a: RoadRect, b: RoadRect, eps = 1e-4): boolean {
  const overlapX = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const overlapZ = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
  return overlapX > eps && overlapZ > eps;
}

function segmentIntersectsRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  rect: { minX: number; maxX: number; minZ: number; maxZ: number }
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const checks: [number, number][] = [
    [-dx, x1 - rect.minX],
    [dx, rect.maxX - x1],
    [-dz, z1 - rect.minZ],
    [dz, rect.maxZ - z1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

test('buildNonOverlappingRoadLayout produces zero overlapping asphalt rectangles', () => {
  const layout = buildNonOverlappingRoadLayout(ROADS, ROUNDABOUTS);
  const allRects: RoadRect[] = [...layout.straightSegments, ...layout.intersections];

  assert.ok(layout.straightSegments.length > 0, 'Expected straight segments');
  assert.equal(layout.intersections.length, 11 * 9 - ROUNDABOUTS.length);

  for (let i = 0; i < allRects.length; i++) {
    for (let j = i + 1; j < allRects.length; j++) {
      assert.equal(
        rectsOverlap(allRects[i], allRects[j]),
        false,
        `Road rects ${i} and ${j} overlap: ${JSON.stringify(allRects[i])} vs ${JSON.stringify(allRects[j])}`
      );
    }
  }
});

test('buildNonOverlappingRoadLayout keeps straight roads clear of roundabout zones', () => {
  const apronMargin = 4.4;
  const layout = buildNonOverlappingRoadLayout(ROADS, ROUNDABOUTS, apronMargin);

  for (const rb of ROUNDABOUTS) {
    const clearR = rb.roadOuterRadius + apronMargin;
    for (const seg of layout.straightSegments) {
      if (seg.axis === 'z' && Math.abs(seg.x - rb.x) < rb.roadOuterRadius) {
        const minZ = seg.z - seg.d / 2;
        const maxZ = seg.z + seg.d / 2;
        assert.ok(
          maxZ <= rb.z - clearR + 1e-4 || minZ >= rb.z + clearR - 1e-4,
          `N-S segment at x=${seg.x} intrudes on roundabout ${rb.id}`
        );
      }
      if (seg.axis === 'x' && Math.abs(seg.z - rb.z) < rb.roadOuterRadius) {
        const minX = seg.x - seg.w / 2;
        const maxX = seg.x + seg.w / 2;
        assert.ok(
          maxX <= rb.x - clearR + 1e-4 || minX >= rb.x + clearR - 1e-4,
          `E-W segment at z=${seg.z} intrudes on roundabout ${rb.id}`
        );
      }
    }
  }
});

test('buildNonOverlappingRoadLayout preserves total road area minus roundabout cutouts', () => {
  const layout = buildNonOverlappingRoadLayout(ROADS, ROUNDABOUTS);
  const allRects: RoadRect[] = [...layout.straightSegments, ...layout.intersections];

  const totalArea = allRects.reduce((sum, r) => sum + r.w * r.d, 0);
  assert.ok(totalArea > 90000 && totalArea < 120000, `Unexpected road area: ${totalArea}`);
});

test('buildRaisedSidewalkLayout keeps sidewalk slabs clear of roads and intersections', () => {
  const roadLayout = buildNonOverlappingRoadLayout(ROADS, ROUNDABOUTS);
  const allRoads: RoadRect[] = [...roadLayout.straightSegments, ...roadLayout.intersections];
  const sw = buildRaisedSidewalkLayout(ROADS, ROUNDABOUTS);

  assert.ok(sw.slabs.length > 200, `Expected full-city sidewalk slabs, got ${sw.slabs.length}`);
  assert.ok(sw.curbs.length > 200, `Expected granite curbs, got ${sw.curbs.length}`);
  assert.ok(sw.curbRamps.length > 40, `Expected dropped curb ramps, got ${sw.curbRamps.length}`);

  for (let i = 0; i < sw.slabs.length; i++) {
    const slab = sw.slabs[i];
    for (let j = 0; j < allRoads.length; j++) {
      assert.equal(
        rectsOverlap(slab, allRoads[j], 0.01),
        false,
        `Sidewalk slab ${i} overlaps road ${j}: ${JSON.stringify(slab)} vs ${JSON.stringify(allRoads[j])}`
      );
    }
    for (let j = i + 1; j < sw.slabs.length; j++) {
      assert.equal(
        rectsOverlap(slab, sw.slabs[j], 0.01),
        false,
        `Sidewalk slabs ${i} and ${j} overlap: ${JSON.stringify(slab)} vs ${JSON.stringify(sw.slabs[j])}`
      );
    }
  }

  for (const ramp of sw.curbRamps) {
    for (const curb of sw.curbs) {
      assert.equal(
        rectsOverlap(ramp, curb, 0.01),
        false,
        `Curb ramp overlaps tall curb: ${JSON.stringify(ramp)} vs ${JSON.stringify(curb)}`
      );
    }
  }
});

test('buildStreetMarkingLayout places crosswalks and stop lines clear of roundabouts', () => {
  const markings = buildStreetMarkingLayout(ROADS, ROUNDABOUTS);
  assert.ok(markings.crosswalks.length >= 100, `Expected full crosswalk coverage, got ${markings.crosswalks.length}`);
  assert.equal(markings.stopLines.length, markings.crosswalks.length);

  for (const cw of markings.crosswalks) {
    for (const rb of ROUNDABOUTS) {
      assert.ok(
        Math.hypot(cw.x - rb.x, cw.z - rb.z) >= rb.roadOuterRadius + 1,
        `Crosswalk intrudes on roundabout ${rb.id}`
      );
    }
  }
});

test('all buildings, comic buildings, and shops stay clear of roads, roundabouts, and each other', () => {
  const comicBuildings = ALL_BUILDINGS.filter((b) => b.style.startsWith('comic_'));
  assert.ok(comicBuildings.length >= 20, `Expected >=20 comic buildings, got ${comicBuildings.length}`);

  const allRects: (RoadRect & { id: string })[] = [
    ...ALL_BUILDINGS.map((b) => ({ id: b.id, x: b.x, z: b.z, w: b.w, d: b.d })),
    ...WORLD_SHOPS.map((s) => ({ id: s.id, x: s.pos.x, z: s.pos.z, w: 17.0, d: 15.0 })),
  ];

  for (let i = 0; i < allRects.length; i++) {
    const a = allRects[i];
    for (const r of ROADS) {
      assert.equal(
        rectsOverlap(a, r, 0.05),
        false,
        `Structure ${a.id} overlaps road ${JSON.stringify(r)}`
      );
    }
    for (const rb of ROUNDABOUTS) {
      const nearestX = Math.max(a.x - a.w / 2, Math.min(rb.x, a.x + a.w / 2));
      const nearestZ = Math.max(a.z - a.d / 2, Math.min(rb.z, a.z + a.d / 2));
      assert.ok(
        Math.hypot(nearestX - rb.x, nearestZ - rb.z) >= rb.curbOuterRadius - 0.1,
        `Structure ${a.id} intrudes on roundabout ${rb.id}`
      );
    }
    for (let j = i + 1; j < allRects.length; j++) {
      assert.equal(
        rectsOverlap(a, allRects[j], 0.05),
        false,
        `Structures ${a.id} and ${allRects[j].id} overlap`
      );
    }
  }
});

test('all WORLD_SHOPS entries have solid building and camera colliders', () => {
  for (const shop of WORLD_SHOPS) {
    const hasCollider = BUILDING_COLLIDERS.some(
      (c) => shop.pos.x > c.minX && shop.pos.x < c.maxX && shop.pos.z > c.minZ && shop.pos.z < c.maxZ
    );
    const hasCamBox = CAMERA_OBSTACLE_BOXES.some(
      (c) => shop.pos.x > c.minX && shop.pos.x < c.maxX && shop.pos.z > c.minZ && shop.pos.z < c.maxZ
    );
    assert.ok(hasCollider, `Missing BUILDING_COLLIDERS entry for shop ${shop.id}`);
    assert.ok(hasCamBox, `Missing CAMERA_OBSTACLE_BOXES entry for shop ${shop.id}`);
  }
});

test('police and cartel patrol routes stay clear of buildings', () => {
  const routes = [
    ...POLICE_PATROL_ROUTES.map((r, i) => ({ name: `police_${r.id ?? i}`, pts: r.waypoints })),
    ...CARTEL_PATROL_ROUTES.map((r, i) => ({ name: `cartel_${r.id ?? i}`, pts: r.waypoints })),
  ];
  const boxes = ALL_BUILDINGS.map((b) => ({
    id: b.id,
    minX: b.x - b.w / 2,
    maxX: b.x + b.w / 2,
    minZ: b.z - b.d / 2,
    maxZ: b.z + b.d / 2,
  }));

  for (const route of routes) {
    for (let i = 0; i < route.pts.length; i++) {
      const p1 = route.pts[i];
      const p2 = route.pts[(i + 1) % route.pts.length];
      for (const box of boxes) {
        assert.equal(
          segmentIntersectsRect(p1.x, p1.z, p2.x, p2.z, box),
          false,
          `Patrol route ${route.name} segment ${i} intersects building ${box.id}`
        );
      }
    }
  }
});

