/**
 * Authoritative Roundabout (Kreisverkehr) Definitions, Physics Colliders,
 * Route Expansion (CCW / Rechtsverkehr), and Yielding Traffic AI.
 *
 * Coordinate convention (Three.js ground plane):
 *   +X = East, -X = West, +Z = South, -Z = North
 *   In Rechtsverkehr (right-hand drive), vehicles circulate COUNTER-CLOCKWISE
 *   when viewed from above (+Y): West -> South -> East -> North -> West.
 *   In polar angle theta = atan2(z - cz, x - cx), CCW corresponds to DECREASING theta.
 */

export type RoundaboutMonument = 'fountain' | 'obelisk' | 'garden';

export interface RoundaboutDef {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Physical stone curb radius of the elevated, non-drivable center island */
  islandRadius: number;
  /** Outer radius of the circular asphalt roadway */
  roadOuterRadius: number;
  /** Radius of the curved outer sidewalk/curb border at diagonal corners */
  curbOuterRadius: number;
  /** Ideal lane centerline radius inside the circular roadway */
  orbitRadius: number;
  /** Distance from center where straight approach roads flare into the circle */
  flareLength: number;
  /** Half-width of standard intersecting avenues (9m / 2 = 4.5m) */
  approachHalfWidth: number;
  /** Right-hand lane offset from straight road centerline */
  laneOffset: number;
  monument: RoundaboutMonument;
}

/**
 * Authoritative angular half-width (radians) where each cardinal straight road arm
 * flares smoothly into the circular roundabout ring. Guarantees roadOuterRadius * sin(alpha)
 * exceeds the 4.5m straight road half-width on every roundabout (zero pinch or gap).
 */
export const ROUNDABOUT_FLARE_ALPHA = 0.48;

export const ROUNDABOUTS: RoundaboutDef[] = [
  {
    id: 'rb_dt',
    name: 'Downtown Brunnen-Kreisel',
    x: -46,
    z: -46,
    islandRadius: 5.0,
    roadOuterRadius: 11.0,
    curbOuterRadius: 12.15,
    orbitRadius: 8.1,
    flareLength: 15.2,
    approachHalfWidth: 4.5,
    laneOffset: 2.35,
    monument: 'fountain',
  },
  {
    id: 'rb_ges',
    name: 'Finanz-Obelisk Kreisel',
    x: 46,
    z: -46,
    islandRadius: 5.0,
    roadOuterRadius: 11.0,
    curbOuterRadius: 12.15,
    orbitRadius: 8.1,
    flareLength: 15.2,
    approachHalfWidth: 4.5,
    laneOffset: 2.35,
    monument: 'obelisk',
  },
  {
    id: 'rb_vor',
    name: 'Vorstadt Garten-Kreisel',
    x: -190,
    z: -46,
    islandRadius: 5.6,
    roadOuterRadius: 11.8,
    curbOuterRadius: 13.0,
    orbitRadius: 8.75,
    flareLength: 16.0,
    approachHalfWidth: 4.5,
    laneOffset: 2.35,
    monument: 'garden',
  },
  {
    id: 'rb_ben',
    name: 'Benzie Plaza Kreisel',
    x: 190,
    z: 46,
    islandRadius: 5.6,
    roadOuterRadius: 11.8,
    curbOuterRadius: 13.0,
    orbitRadius: 8.75,
    flareLength: 16.0,
    approachHalfWidth: 4.5,
    laneOffset: 2.35,
    monument: 'fountain',
  },
];

export interface SplitterCollider {
  roundaboutId: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Physical raised centerline splitter islands (Fahrbahnteiler) on each of the 4
 * N/S/E/W arms of every roundabout. They sit centered on the road axis (width 0.86m)
 * between roadOuterRadius + 0.5m and roadOuterRadius + 3.7m, keeping incoming &
 * outgoing lanes physically separated without blocking normal 2.35m lane traffic.
 */
export const ROUNDABOUT_SPLITTER_COLLIDERS: SplitterCollider[] = ROUNDABOUTS.flatMap((rb) => {
  const innerD = rb.roadOuterRadius + 0.55;
  const outerD = rb.roadOuterRadius + 3.65;
  const halfThick = 0.42;
  return [
    // East arm (+X)
    {
      roundaboutId: rb.id,
      minX: rb.x + innerD,
      maxX: rb.x + outerD,
      minZ: rb.z - halfThick,
      maxZ: rb.z + halfThick,
    },
    // West arm (-X)
    {
      roundaboutId: rb.id,
      minX: rb.x - outerD,
      maxX: rb.x - innerD,
      minZ: rb.z - halfThick,
      maxZ: rb.z + halfThick,
    },
    // South arm (+Z)
    {
      roundaboutId: rb.id,
      minX: rb.x - halfThick,
      maxX: rb.x + halfThick,
      minZ: rb.z + innerD,
      maxZ: rb.z + outerD,
    },
    // North arm (-Z)
    {
      roundaboutId: rb.id,
      minX: rb.x - halfThick,
      maxX: rb.x + halfThick,
      minZ: rb.z - outerD,
      maxZ: rb.z - innerD,
    },
  ];
});

export function getRoundaboutAt(x: number, z: number, extraMargin = 0): RoundaboutDef | null {
  for (let i = 0; i < ROUNDABOUTS.length; i++) {
    const rb = ROUNDABOUTS[i];
    if (Math.hypot(x - rb.x, z - rb.z) <= rb.roadOuterRadius + extraMargin) {
      return rb;
    }
  }
  return null;
}

/**
 * Resolves circular collisions against all raised roundabout central islands
 * and approach splitter islands so neither player vehicles, NPCs, pedestrians,
 * nor AI traffic can ever drive through or clip into the center island.
 */
export function resolveRoundaboutObstacleCollisions(
  x: number,
  z: number,
  entityRadius: number
): { x: number; z: number; hitIsland: RoundaboutDef | null; normalX: number; normalZ: number } {
  let nx = x;
  let nz = z;
  let hitIsland: RoundaboutDef | null = null;
  let normalX = 0;
  let normalZ = 0;

  // 1. Solid raised central islands (radius = islandRadius + 0.24 curb thickness)
  for (let i = 0; i < ROUNDABOUTS.length; i++) {
    const rb = ROUNDABOUTS[i];
    const minDist = rb.islandRadius + 0.24 + entityRadius;
    const dx = nx - rb.x;
    const dz = nz - rb.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const ux = dx / dist;
        const uz = dz / dist;
        nx = rb.x + ux * minDist;
        nz = rb.z + uz * minDist;
        hitIsland = rb;
        normalX = ux;
        normalZ = uz;
      } else {
        nx = rb.x;
        nz = rb.z + minDist;
        hitIsland = rb;
        normalX = 0;
        normalZ = 1;
      }
    }
  }

  // 2. Approach splitter islands (Fahrbahnteiler)
  for (let i = 0; i < ROUNDABOUT_SPLITTER_COLLIDERS.length; i++) {
    const c = ROUNDABOUT_SPLITTER_COLLIDERS[i];
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < entityRadius * entityRadius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = entityRadius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const left = Math.abs(nx - c.minX);
        const right = Math.abs(c.maxX - nx);
        const top = Math.abs(nz - c.minZ);
        const bottom = Math.abs(c.maxZ - nz);
        const min = Math.min(left, right, top, bottom);
        if (min === left) nx = c.minX - entityRadius;
        else if (min === right) nx = c.maxX + entityRadius;
        else if (min === top) nz = c.minZ - entityRadius;
        else nz = c.maxZ + entityRadius;
      }
    }
  }

  return { x: nx, z: nz, hitIsland, normalX, normalZ };
}

export type CompiledWaypointRole = 'road' | 'rb_yield_entry' | 'rb_circle' | 'rb_exit';

export interface CompiledWaypoint {
  x: number;
  z: number;
  role: CompiledWaypointRole;
  roundaboutId?: string;
  /** Angle around roundabout center (radians, atan2(z - cz, x - cx)) */
  rbTheta?: number;
}

type ArmDir = 'E' | 'S' | 'W' | 'N';

const ARM_ANGLES: Record<ArmDir, number> = {
  E: 0,
  S: Math.PI / 2,
  W: Math.PI,
  N: -Math.PI / 2,
};

function armFromVector(vx: number, vz: number): ArmDir {
  if (Math.abs(vx) >= Math.abs(vz)) {
    return vx >= 0 ? 'E' : 'W';
  }
  return vz >= 0 ? 'S' : 'N';
}

function getArmLanePoint(rb: RoundaboutDef, arm: ArmDir, kind: 'in' | 'out', dist: number): { x: number; z: number } {
  const off = rb.laneOffset;
  // Right-hand traffic (Rechtsverkehr) relative to center:
  // East arm (+X): in = heading West (-X) -> z = cz - off; out = heading East (+X) -> z = cz + off
  // South arm (+Z): in = heading North (-Z) -> x = cx + off; out = heading South (+Z) -> x = cx - off
  // West arm (-X): in = heading East (+X) -> z = cz + off; out = heading West (-X) -> z = cz - off
  // North arm (-Z): in = heading South (+Z) -> x = cx - off; out = heading North (-Z) -> x = cx + off
  switch (arm) {
    case 'E':
      return { x: rb.x + dist, z: rb.z + (kind === 'in' ? -off : off) };
    case 'S':
      return { x: rb.x + (kind === 'in' ? off : -off), z: rb.z + dist };
    case 'W':
      return { x: rb.x - dist, z: rb.z + (kind === 'in' ? off : -off) };
    case 'N':
      return { x: rb.x + (kind === 'in' ? -off : off), z: rb.z - dist };
  }
}

function segmentCircleNearestDist(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(ax - cx, az - cz);
  const t = Math.max(0, Math.min(1, ((cx - ax) * abx + (cz - az) * abz) / lenSq));
  const px = ax + abx * t;
  const pz = az + abz * t;
  return Math.hypot(px - cx, pz - cz);
}

/**
 * Generates smooth CCW circular waypoints between incoming arm and outgoing arm
 * on a roundabout.
 *
 * Notice how polar angle theta = atan2(z - cz, x - cx) behaves:
 * - East arm: in is at -off (small negative angle -alpha), out is at +off (+alpha)
 * - South arm: angle pi/2, in is +off (pi/2 - alpha), out is -off (pi/2 + alpha)
 * - West arm: angle pi, in is +off (pi - alpha), out is -off (-pi + alpha)
 * - North arm: angle -pi/2, in is -off (-pi/2 - alpha), out is +off (-pi/2 + alpha)
 * Because vehicles circulate COUNTER-CLOCKWISE (decreasing theta),
 * we always sweep dTheta = thetaOut - thetaIn wrapped strictly into [-2*PI, -0.25].
 */
function buildRoundaboutTransitWaypoints(
  rb: RoundaboutDef,
  inArm: ArmDir,
  outArm: ArmDir
): CompiledWaypoint[] {
  const pts: CompiledWaypoint[] = [];
  const alpha = Math.asin(Math.min(0.85, rb.laneOffset / rb.orbitRadius));
  const thetaIn = ARM_ANGLES[inArm] - alpha;
  const thetaOut = ARM_ANGLES[outArm] + alpha;

  // 1. Align cleanly onto the right-hand approach lane BEFORE the splitter island & crosswalk
  const alignDist = rb.roadOuterRadius + 4.5;
  const alignPt = getArmLanePoint(rb, inArm, 'in', alignDist);
  pts.push({
    x: alignPt.x,
    z: alignPt.z,
    role: 'road',
    roundaboutId: rb.id,
    rbTheta: thetaIn,
  });

  // 2. Yield line (Wartelinie / Haifischzähne) right at the mouth of the roundabout ring
  const yieldDist = rb.roadOuterRadius + 1.05;
  const entryPt = getArmLanePoint(rb, inArm, 'in', yieldDist);
  pts.push({
    x: entryPt.x,
    z: entryPt.z,
    role: 'rb_yield_entry',
    roundaboutId: rb.id,
    rbTheta: thetaIn,
  });

  // 3. Smooth CCW arc points at orbitRadius from thetaIn to thetaOut
  let delta = thetaOut - thetaIn;
  while (delta > -0.2) {
    delta -= Math.PI * 2;
  }
  while (delta < -Math.PI * 2 - 0.1) {
    delta += Math.PI * 2;
  }

  const arcLen = Math.abs(delta) * rb.orbitRadius;
  const steps = Math.max(3, Math.ceil(arcLen / 2.5));
  for (let s = 0; s <= steps; s++) {
    const theta = thetaIn + (delta * s) / steps;
    pts.push({
      x: rb.x + Math.cos(theta) * rb.orbitRadius,
      z: rb.z + Math.sin(theta) * rb.orbitRadius,
      role: 'rb_circle',
      roundaboutId: rb.id,
      rbTheta: theta,
    });
  }

  // 4. Clean exit past the crosswalk & splitter island on the right-hand lane
  const exitMouthDist = rb.roadOuterRadius + 1.1;
  const exitMouthPt = getArmLanePoint(rb, outArm, 'out', exitMouthDist);
  pts.push({
    x: exitMouthPt.x,
    z: exitMouthPt.z,
    role: 'rb_exit',
    roundaboutId: rb.id,
    rbTheta: thetaOut,
  });

  const exitClearDist = rb.roadOuterRadius + 4.5;
  const exitClearPt = getArmLanePoint(rb, outArm, 'out', exitClearDist);
  pts.push({
    x: exitClearPt.x,
    z: exitClearPt.z,
    role: 'rb_exit',
    roundaboutId: rb.id,
    rbTheta: thetaOut,
  });

  return pts;
}

/**
 * Expands a closed loop of straight-road waypoints into a complete, geometrically
 * valid route that NEVER cuts through any roundabout center island:
 * - Segments passing near a roundabout center are intercepted before the flare,
 *   routed through `rb_yield_entry` -> CCW `rb_circle` arc -> `rb_exit`.
 * - Waypoints placed directly inside/at a roundabout center (e.g., turns at
 *   (-46, -46), (46, -46), (190, 46)) automatically connect the incoming road arm
 *   and outgoing road arm via a smooth CCW roundabout arc!
 */
export function compileRoundaboutRoute(rawWaypoints: { x: number; z: number }[]): CompiledWaypoint[] {
  if (rawWaypoints.length < 2) {
    return rawWaypoints.map((p) => ({ x: p.x, z: p.z, role: 'road' }));
  }

  const n = rawWaypoints.length;
  const out: CompiledWaypoint[] = [];

  for (let i = 0; i < n; i++) {
    const curr = rawWaypoints[i];
    const next = rawWaypoints[(i + 1) % n];
    const prev = rawWaypoints[(i - 1 + n) % n];

    // Case A: Corner waypoint lies right inside a roundabout (e.g., a 90° turn at (cx, cz))
    const currRb = getRoundaboutAt(curr.x, curr.z, 1.5);
    if (currRb) {
      const inArm = armFromVector(prev.x - currRb.x, prev.z - currRb.z);
      const outArm = armFromVector(next.x - currRb.x, next.z - currRb.z);
      const transit = buildRoundaboutTransitWaypoints(currRb, inArm, outArm);
      out.push(...transit);
    } else {
      out.push({ x: curr.x, z: curr.z, role: 'road' });
    }

    // Case B: Segment curr -> next crosses through intermediate roundabout(s) without stopping
    const segLen = Math.hypot(next.x - curr.x, next.z - curr.z);
    if (segLen < 1) continue;

    // Collect all roundabouts intersected cleanly between curr and next (not curr or next themselves)
    const crossed: { rb: RoundaboutDef; projT: number }[] = [];
    for (let rIdx = 0; rIdx < ROUNDABOUTS.length; rIdx++) {
      const rb = ROUNDABOUTS[rIdx];
      if (Math.hypot(curr.x - rb.x, curr.z - rb.z) < rb.roadOuterRadius + 1.5) continue;
      if (Math.hypot(next.x - rb.x, next.z - rb.z) < rb.roadOuterRadius + 1.5) continue;
      const d = segmentCircleNearestDist(curr.x, curr.z, next.x, next.z, rb.x, rb.z);
      if (d < rb.roadOuterRadius - 0.8) {
        const projT =
          ((rb.x - curr.x) * (next.x - curr.x) + (rb.z - curr.z) * (next.z - curr.z)) /
          (segLen * segLen);
        if (projT > 0.01 && projT < 0.99) {
          crossed.push({ rb, projT });
        }
      }
    }

    crossed.sort((a, b) => a.projT - b.projT);

    for (let k = 0; k < crossed.length; k++) {
      const rb = crossed[k].rb;
      const inArm = armFromVector(curr.x - rb.x, curr.z - rb.z);
      const outArm = armFromVector(next.x - rb.x, next.z - rb.z);
      out.push(...buildRoundaboutTransitWaypoints(rb, inArm, outArm));
    }
  }

  // Deduplicate adjacent identical waypoints
  const deduped: CompiledWaypoint[] = [];
  for (let i = 0; i < out.length; i++) {
    const pt = out[i];
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) > 0.45) {
      deduped.push(pt);
    }
  }
  return deduped;
}

export interface LiveVehicleObstacle {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

function normalizeAngleDiff(target: number, source: number): number {
  let d = target - source;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Evaluates German/European roundabout right-of-way (Vorfahrt im Kreisverkehr) +
 * safe following distance for an AI vehicle approaching or circulating a roundabout.
 *
 * Returns a speed multiplier in [0, 1].
 */
export function evaluateTrafficYieldFactor(
  selfId: string,
  selfX: number,
  selfZ: number,
  selfYaw: number,
  targetWp: CompiledWaypoint,
  waitSeconds: number,
  otherVehicles: LiveVehicleObstacle[]
): number {
  let factor = 1.0;
  const fwdX = Math.sin(selfYaw);
  const fwdZ = Math.cos(selfYaw);

  // 1. Roundabout entry yield rule: vehicles ALREADY inside the roundabout have right of way
  if (targetWp.role === 'rb_yield_entry' && targetWp.roundaboutId) {
    const rb = ROUNDABOUTS.find((r) => r.id === targetWp.roundaboutId);
    if (rb) {
      const distToYieldPt = Math.hypot(targetWp.x - selfX, targetWp.z - selfZ);
      const selfCenterDist = Math.hypot(selfX - rb.x, selfZ - rb.z);
      // Check when close to the entry yield line (just before entering the circular ring)
      if (distToYieldPt < 5.2 && selfCenterDist > rb.roadOuterRadius - 0.8) {
        const entryTheta = Math.atan2(targetWp.z - rb.z, targetWp.x - rb.x);
        for (let i = 0; i < otherVehicles.length; i++) {
          const ov = otherVehicles[i];
          if (ov.id === selfId) continue;
          const ovDist = Math.hypot(ov.x - rb.x, ov.z - rb.z);
          // Is the other vehicle inside the circular roadway?
          if (ovDist > rb.islandRadius - 0.5 && ovDist < rb.roadOuterRadius + 1.2) {
            const ovTheta = Math.atan2(ov.z - rb.z, ov.x - rb.x);
            // In CCW (decreasing theta), vehicles UPSTREAM from our left have theta = entryTheta + [0.15 .. 1.95 rad]
            let upstreamAngle = ovTheta - entryTheta;
            while (upstreamAngle < -Math.PI) upstreamAngle += Math.PI * 2;
            while (upstreamAngle > Math.PI) upstreamAngle -= Math.PI * 2;

            // Threat if circulating car is approaching our entry sector from the left
            // or already right inside our entry quadrant (unless we waited > 4.5s deadlock safeguard & clear > 6m)
            const directGap = Math.hypot(ov.x - selfX, ov.z - selfZ);
            if (directGap < 6.4 || (upstreamAngle > -0.25 && upstreamAngle < 1.85 && (waitSeconds < 4.5 || directGap < 8.5))) {
              return 0;
            }
          }
        }
      }
    }
  }

  // 2. Forward vehicle-to-vehicle spacing & collision avoidance (works inside & outside roundabouts)
  for (let i = 0; i < otherVehicles.length; i++) {
    const ov = otherVehicles[i];
    if (ov.id === selfId) continue;
    const dx = ov.x - selfX;
    const dz = ov.z - selfZ;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 || d > 8.2) continue;

    const projFwd = (dx * fwdX + dz * fwdZ) / d;
    const perpDist = Math.abs(dx * fwdZ - dz * fwdX);

    if (projFwd > 0.52 && perpDist < 2.65) {
      if (d < 4.2) {
        return 0;
      }
      if (d < 7.8) {
        const gapFactor = Math.max(0.22, (d - 4.2) / 3.6);
        // Only yield gently if the vehicle ahead is roughly moving in same direction or crossing
        const yawDiff = Math.abs(normalizeAngleDiff(ov.yaw, selfYaw));
        if (yawDiff < Math.PI * 0.65 || d < 5.2) {
          factor = Math.min(factor, gapFactor);
        }
      }
    }
  }

  return factor;
}

/**
 * Steering helper for free-roaming / pursuing vehicles (like Police Cars in 'chase' mode):
 * if the straight vector toward target crosses a roundabout's central island, bend the
 * steering vector tangentially counter-clockwise around the island so chasing cars
 * sweep realistically around the roundabout instead of slamming into the middle!
 */
export function steerAroundRoundaboutIslands(
  curX: number,
  curZ: number,
  targetX: number,
  targetZ: number,
  carRadius = 1.45
): { dirX: number; dirZ: number } {
  const rawDx = targetX - curX;
  const rawDz = targetZ - curZ;
  const rawLen = Math.hypot(rawDx, rawDz);
  if (rawLen < 1e-4) return { dirX: 0, dirZ: 1 };

  const ux = rawDx / rawLen;
  const uz = rawDz / rawLen;

  for (let i = 0; i < ROUNDABOUTS.length; i++) {
    const rb = ROUNDABOUTS[i];
    const safeClearance = rb.islandRadius + carRadius + 1.1;
    const dCenter = Math.hypot(curX - rb.x, curZ - rb.z);
    if (dCenter > rb.roadOuterRadius + 4.0) continue;

    // Closest point on segment cur -> target to island center
    const relX = rb.x - curX;
    const relZ = rb.z - curZ;
    const proj = relX * ux + relZ * uz;
    if (proj <= 0 || proj >= rawLen) continue;

    const closestX = curX + ux * proj;
    const closestZ = curZ + uz * proj;
    const perpDist = Math.hypot(closestX - rb.x, closestZ - rb.z);

    if (perpDist < safeClearance) {
      // Steer along CCW tangent (+sin(theta), -cos(theta)) + outward radial keep-clear
      const theta = Math.atan2(curZ - rb.z, curX - rb.x);
      const tangX = Math.sin(theta);
      const tangZ = -Math.cos(theta);
      const outX = Math.cos(theta);
      const outZ = Math.sin(theta);
      const radialBias = dCenter < rb.orbitRadius ? 0.45 : -0.15;
      const sx = tangX + outX * radialBias;
      const sz = tangZ + outZ * radialBias;
      const sl = Math.hypot(sx, sz) || 1;
      return { dirX: sx / sl, dirZ: sz / sl };
    }
  }

  return { dirX: ux, dirZ: uz };
}
