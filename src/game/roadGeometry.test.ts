import test from 'node:test';
import assert from 'node:assert/strict';
import { ROADS } from './cityLayout.ts';
import { ROUNDABOUTS } from './roundabouts.ts';
import { buildNonOverlappingRoadLayout, type RoadRect } from './roadGeometry.ts';

function rectsOverlap(a: RoadRect, b: RoadRect, eps = 1e-4): boolean {
  const overlapX = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const overlapZ = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
  return overlapX > eps && overlapZ > eps;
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
