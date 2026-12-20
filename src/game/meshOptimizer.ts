import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface MeshMergeItem {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  relMatrix: THREE.Matrix4;
}

interface LineMergeItem {
  line: THREE.LineSegments;
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  relMatrix: THREE.Matrix4;
}

const NOOP_RAYCAST = () => {};

/**
 * Merges static child Mesh and LineSegments objects under `root` grouped by material
 * (and shadow flags for meshes) into single BufferGeometries in `root` local space.
 *
 * Preserves exact Material object identities (so shared emissive/neon animation works),
 * leaves `skipObjects` subtrees and multi-material meshes untouched, and cleanly
 * disposes consumed geometries.
 */
export function mergeStaticGroupByMaterial(
  root: THREE.Group,
  skipObjects?: Set<THREE.Object3D>
): void {
  if (root.children.length === 0) return;

  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const meshBuckets = new Map<string, MeshMergeItem[]>();
  const lineBuckets = new Map<string, LineMergeItem[]>();
  const referencedGeos = new Set<THREE.BufferGeometry>();

  const visit = (obj: THREE.Object3D) => {
    if (obj !== root && skipObjects?.has(obj)) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) return;

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (Array.isArray(mesh.material)) {
        referencedGeos.add(mesh.geometry);
      } else {
        const key = `${mesh.material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}`;
        let list = meshBuckets.get(key);
        if (!list) {
          list = [];
          meshBuckets.set(key, list);
        }
        list.push({
          mesh,
          geo: mesh.geometry,
          mat: mesh.material,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          relMatrix: relMat.copy(invRoot).multiply(mesh.matrixWorld).clone(),
        });
      }
    } else if ((obj as THREE.LineSegments).isLineSegments) {
      const line = obj as THREE.LineSegments;
      if (Array.isArray(line.material)) {
        referencedGeos.add(line.geometry);
      } else {
        const key = line.material.uuid;
        let list = lineBuckets.get(key);
        if (!list) {
          list = [];
          lineBuckets.set(key, list);
        }
        list.push({
          line,
          geo: line.geometry,
          mat: line.material,
          relMatrix: relMat.copy(invRoot).multiply(line.matrixWorld).clone(),
        });
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      visit(obj.children[i]);
    }
  };

  visit(root);

  const disposedCandidates = new Set<THREE.BufferGeometry>();

  // 1. Merge Mesh buckets (only when >= 2 meshes share a bucket)
  for (const items of meshBuckets.values()) {
    if (items.length < 2) {
      if (items.length === 1) referencedGeos.add(items[0].geo);
      continue;
    }

    const cloned: THREE.BufferGeometry[] = [];
    let anyHasNormal = false;
    let anyHasUv = false;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const src = item.geo;
      const g = src.index ? src.toNonIndexed() : src.clone();
      g.applyMatrix4(item.relMatrix);
      if (g.attributes.normal) anyHasNormal = true;
      if (g.attributes.uv) anyHasUv = true;
      cloned.push(g);
    }

    let valid = true;
    for (let i = 0; i < cloned.length; i++) {
      const g = cloned[i];
      const posAttr = g.attributes.position;
      if (!posAttr || posAttr.count === 0) {
        valid = false;
        break;
      }
      if (anyHasNormal && !g.attributes.normal) {
        g.computeVertexNormals();
      }
      if (anyHasUv && !g.attributes.uv) {
        g.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2)
        );
      }
      // Strip inconsistent extra attributes (e.g. tangent, color, uv1) so mergeGeometries succeeds
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          g.deleteAttribute(attrName);
        }
      }
    }

    const merged = valid ? mergeGeometries(cloned, false) : null;
    for (let i = 0; i < cloned.length; i++) {
      cloned[i].dispose();
    }

    if (!merged) {
      for (let i = 0; i < items.length; i++) {
        referencedGeos.add(items[i].geo);
      }
      continue;
    }

    const first = items[0];
    const mergedMesh = new THREE.Mesh(merged, first.mat);
    mergedMesh.castShadow = first.castShadow;
    mergedMesh.receiveShadow = first.receiveShadow;
    mergedMesh.raycast = NOOP_RAYCAST;
    root.add(mergedMesh);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.mesh.parent?.remove(item.mesh);
      disposedCandidates.add(item.geo);
    }
  }

  // 2. Merge LineSegments buckets (ink outlines, wireframes, stripes)
  for (const items of lineBuckets.values()) {
    if (items.length < 2) {
      if (items.length === 1) referencedGeos.add(items[0].geo);
      continue;
    }

    const cloned: THREE.BufferGeometry[] = [];
    let valid = true;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const g = item.geo.index ? item.geo.toNonIndexed() : item.geo.clone();
      const posAttr = g.attributes.position;
      if (!posAttr || posAttr.count === 0) {
        valid = false;
        cloned.push(g);
        break;
      }
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position') {
          g.deleteAttribute(attrName);
        }
      }
      g.applyMatrix4(item.relMatrix);
      cloned.push(g);
    }

    const merged = valid ? mergeGeometries(cloned, false) : null;
    for (let i = 0; i < cloned.length; i++) {
      cloned[i].dispose();
    }

    if (!merged) {
      for (let i = 0; i < items.length; i++) {
        referencedGeos.add(items[i].geo);
      }
      continue;
    }

    const mergedLine = new THREE.LineSegments(merged, items[0].mat);
    mergedLine.raycast = NOOP_RAYCAST;
    root.add(mergedLine);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.line.parent?.remove(item.line);
      disposedCandidates.add(item.geo);
    }
  }

  // Dispose geometries no longer referenced by any surviving child
  for (const geo of disposedCandidates) {
    if (!referencedGeos.has(geo)) {
      geo.dispose();
    }
  }

  // Prune empty non-root, non-skipped wrapper groups
  const pruneEmptyGroups = (obj: THREE.Object3D): boolean => {
    for (let i = obj.children.length - 1; i >= 0; i--) {
      const child = obj.children[i];
      if (skipObjects?.has(child)) continue;
      if (pruneEmptyGroups(child)) {
        obj.remove(child);
      }
    }
    return (
      obj !== root &&
      !skipObjects?.has(obj) &&
      obj.type === 'Group' &&
      obj.children.length === 0
    );
  };
  pruneEmptyGroups(root);
}
